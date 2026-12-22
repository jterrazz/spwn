import type { Device, Machine } from '../../../../application/fleet/model.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { brokenAfter, UNSERVED } from '../../../../application/fleet/read.ts';
import { request } from '../deadline.ts';
import { shared } from '../visible.ts';
import { retryAfter } from '../watched.ts';
import type { Link, Told } from '../watched.ts';
import { everyOf, heardAt, isObject, textOf, whenAvailable } from './asked.ts';
import type { Listed, Shown } from './listed.ts';
import { shownOf, THIS_DEVICE, watchedOf } from './listed.ts';

const unmeasured = {
    address: UNSERVED,
    cpu: UNSERVED,
    diskFree: UNSERVED,
    machinefile: UNSERVED,
    purpose: UNSERVED,
    system: UNSERVED,
    up: UNSERVED,
    user: UNSERVED,
};
function machineOf(listed: Listed, device: string, shown: Shown | undefined): Machine {
    const memory = shown?.memory;
    return {
        ...unmeasured,
        agent: UNSERVED,
        colour: UNSERVED,
        cpus: shown?.cpus ?? UNSERVED,
        device,
        disk: listed.disk ?? UNSERVED,
        id: listed.id,
        ip: UNSERVED,
        ...(listed.ephemeral === true && listed.state === 'stopped' && shown?.leftover
            ? { leftover: shown.leftover }
            : {}),
        life: listed.ephemeral === true ? 'temporary' : 'kept',
        memory: memory === undefined ? UNSERVED : memory / 1024,
        name: listed.name,
        power: listed.state,
    };
}

function deviceOf(id: string, name: string, local: boolean, machines: Device['machines']): Device {
    return {
        ...unmeasured,
        cpus: UNSERVED,
        disk: UNSERVED,
        id,
        kept: UNSERVED,
        lastSeen: UNSERVED,
        local,
        machines,
        memory: UNSERVED,
        model: UNSERVED,
        name,
        reach: local ? 'ok' : UNSERVED,
        version: UNSERVED,
    };
}

// invariant: only this device carries local machines. Peer rows have no machine list.
function devicesOf(
    fleet: readonly Listed[],
    shown: ReadonlyMap<string, Shown>,
    [paired = [], linked = []]: readonly (readonly string[])[],
): readonly Device[] {
    const here = fleet.find((one) => one.kind === THIS_DEVICE);
    const id = here?.id ?? THIS_DEVICE;
    const machines = fleet
        .filter((one) => one !== here)
        .map((one) => machineOf(one, id, shown.get(one.id)));
    return [
        deviceOf(id, here?.title ?? here?.name ?? 'This device', true, machines),
        ...paired.map((name) => ({
            ...deviceOf(`paired:${name}`, name, false, UNSERVED),
            linked: false,
        })),
        ...linked.map((name) => ({
            ...deviceOf(`linked:${name}`, name, false, UNSERVED),
            linked: true,
        })),
    ];
}

export const REFUSED_BREAK = 60_000;

type Stop = () => void;

function detailsOf(link: Link, status: (id: string, read?: Pending) => void) {
    const details = new Map<string, { listed: Listed; stop: Stop }>();
    const shown = new Map<string, Shown>();
    function update(machines: readonly Listed[]) {
        const guests = machines.filter((one) => one.kind !== THIS_DEVICE);
        for (const [id, { listed, stop }] of details) {
            const next = guests.find((one) => one.id === id);
            if (next?.state !== listed.state || next.ephemeral !== listed.ephemeral) {
                stop();
                details.delete(id);
                shown.delete(id);
                status(id);
            }
        }
        for (const listed of guests) {
            const { id } = listed;
            if (details.has(id)) {
                continue;
            }
            const show = (told: Told) => {
                const value = shownOf(told, id);
                if (value) {
                    shown.set(id, value);
                }
                status(id);
            };
            const stop = whenAvailable(
                link,
                { call: 'machines.show', input: { name: id }, word: {} },
                show,
                {
                    report: (read) => {
                        status(id, read);
                    },
                },
            );
            details.set(id, { listed, stop });
        }
    }
    return { shown, update };
}

function watch(link: Link, heard: Parameters<Follow<readonly Listed[]>>[0]) {
    let broken = 0;
    let watching: Stop | undefined;
    let wait: Stop | undefined;
    function open() {
        let ended = false;
        const show = (told: Told) => {
            const read = watchedOf(told);
            if ('broke' in read) {
                ended = true;
                watching?.();
                broken += 1;
                heard({ kind: 'unread', said: read.broke });
                wait = link.timer.after(
                    read.refused === true ? REFUSED_BREAK : retryAfter(broken),
                    open,
                );
                return;
            }
            broken = 0;
            heard({ kind: 'read', at: heardAt(link), kept: false, value: read.fleet });
        };
        watching = request(link, { call: 'machines.watch', input: {} }, show, {
            stream: true,
            report: heard,
        });
        if (ended) {
            watching();
        }
    }
    open();
    return () => {
        watching?.();
        wait?.();
    };
}

const peers = (list: unknown) => everyOf(list, (row) => textOf(row, 'name')) ?? [];
function peersOf(link: Link, show: (rows: readonly (readonly string[])[], read?: Pending) => void) {
    const list = (told: Told) => {
        const answer = told.kind === 'answer' && isObject(told.answer) ? told.answer : {};
        show([peers(answer.devices), peers(answer.linked)]);
    };
    const report = (read: Pending) => {
        show([], read);
    };
    return whenAvailable(link, { call: 'devices.list', input: {}, word: {} }, list, { report });
}

// invariant: the watch owns the local rows. The list and each detail can fail and recover independently.
export function devicesFollowed(link: Link): Follow<readonly Device[]> {
    return (heard) => {
        let remote: readonly (readonly string[])[] = [];
        let fleet: readonly Listed[] | undefined;
        let last: Read<readonly Device[]> = { kind: 'waiting' };
        let watching: Stop | undefined;
        let pair: Stop | undefined;
        const pending = new Map<string, Pending>();
        const details = detailsOf(link, status);
        function status(key: string, read?: Pending) {
            if (read?.retry) {
                pending.set(key, read);
            } else {
                pending.delete(key);
            }
            if (!fleet) {
                return;
            }
            const { value: refresh } = pending.values().next();
            const value = devicesOf(fleet, details.shown, remote);
            const at = read && last.kind === 'read' ? last.at : heardAt(link);
            last = { at, kept: false, kind: 'read', value, ...(refresh ? { refresh } : {}) };
            heard(last);
        }
        function renew() {
            watching?.();
            pair?.();
            remote = [];
            pending.delete('devices.list');
            watching = watch(link, (read) => {
                fleet = undefined;
                if (read.kind !== 'read') {
                    heard(
                        read.kind === 'unread' && !read.retry ? brokenAfter(last, read.said) : read,
                    );
                    return;
                }
                details.update(read.value);
                fleet = read.value;
                status('machines.watch');
            });
            pair = peersOf(link, (rows, read) => {
                remote = rows;
                status('devices.list', read);
            });
        }
        renew();
        const off = link.acts?.heard(renew);
        return () => {
            off?.();
            watching?.();
            pair?.();
            fleet = undefined;
            details.update([]);
        };
    };
}

// invariant: keep the current page mounted while the resumed watch revalidates the target, even on a failed reply.
export function observed(
    link: Link,
    known: { devices: readonly Device[] | undefined; pending: boolean },
): Follow<readonly Device[]> {
    let last: Read<readonly Device[]> | undefined;
    const follow = devicesFollowed(link);
    const remember: Follow<readonly Device[]> = (heard) =>
        follow((read) => {
            const next =
                last?.kind === 'read' &&
                (read.kind === 'waiting' || (last.kept && read.kind === 'unread'))
                    ? { ...last, kept: true, refresh: read }
                    : read;
            last = next;
            known.pending = next.kind === 'read' && next.kept;
            if (next.kind === 'read') {
                known.devices = next.value;
            }
            heard(next);
        });
    return shared(remember, link.visibility, () => {
        last = undefined;
        known.devices = undefined;
        known.pending = false;
    });
}
