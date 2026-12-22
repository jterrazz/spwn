import type { Device, Machine } from '../../../../application/fleet/model.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { request } from '../deadline.ts';
import { shared } from '../visible.ts';
import { breaking } from '../watched.ts';
import type { Link, Told } from '../watched.ts';
import { everyOf, heardAt, isObject, textOf, whenAvailable } from './asked.ts';
import type { Listed, Shown } from './listed.ts';
import { shownOf, THIS_DEVICE, watchedOf } from './listed.ts';
import type { Seen } from './placed.ts';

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

type Rows = readonly (readonly string[])[];

function peersIn([paired = [], linked = []]: Rows): readonly Device[] {
    return [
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

// invariant: only this device carries local machines. Peer rows have no machine list.
function devicesOf(
    fleet: readonly Listed[],
    shown: ReadonlyMap<string, Shown>,
    remote: Rows | undefined,
): readonly Device[] {
    const here = fleet.find((one) => one.kind === THIS_DEVICE);
    const id = here?.id ?? THIS_DEVICE;
    const machines = fleet
        .filter((one) => one !== here)
        .map((one) => machineOf(one, id, shown.get(one.id)));
    return [
        deviceOf(id, here?.title ?? here?.name ?? 'This device', true, machines),
        ...(remote ? peersIn(remote) : []),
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
                const value = shownOf(told);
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

// invariant: a press asks at once and works once per failure. The tries the window makes on its own say nothing until
// invariant: they answer or fail, so a list that keeps failing never flickers.
function watch(link: Link, heard: Parameters<Follow<readonly Listed[]>>[0]) {
    const breaks = breaking();
    let offer = 0;
    let quiet = false;
    let watching: Stop | undefined;
    let wait: Stop | undefined;
    function stop() {
        offer += 1;
        watching?.();
        wait?.();
    }
    function failed(said: string) {
        offer += 1;
        const mine = offer;
        quiet = true;
        const retry = () => {
            if (mine === offer) {
                stop();
                quiet = false;
                open();
            }
        };
        heard({ kind: 'unread', said, retry });
    }
    function report(read: Pending) {
        if (read.kind === 'unread') {
            failed(read.said);
        } else if (!quiet) {
            heard(read);
        }
    }
    function open() {
        let ended = false;
        const show = (told: Told) => {
            const read = watchedOf(told);
            if ('broke' in read) {
                ended = true;
                watching?.();
                const after = breaks.after(told.kind === 'absent');
                wait = link.timer.after(read.refused === true ? REFUSED_BREAK : after, open);
                failed(read.broke);
                return;
            }
            breaks.clear();
            offer += 1;
            quiet = false;
            heard({ kind: 'read', at: heardAt(link), kept: false, value: read.fleet });
        };
        watching = request(link, { call: 'machines.watch', input: {} }, show, {
            stream: true,
            report,
            resumeAfter: () => breaks.after(false),
        });
        if (ended) {
            watching();
        }
    }
    open();
    return stop;
}

const peers = (list: unknown) => everyOf(list, (row) => textOf(row, 'name')) ?? [];
function peersOf(link: Link, show: (rows: Rows | undefined, read?: Pending) => void) {
    const list = (told: Told) => {
        const answer = told.kind === 'answer' && isObject(told.answer) ? told.answer : {};
        show([peers(answer.devices), peers(answer.linked)]);
    };
    const report = (read: Pending) => {
        show(undefined, read);
    };
    return whenAvailable(link, { call: 'devices.list', input: {}, word: {} }, list, { report });
}

type Devices = Read<readonly Device[]>;
type Fresh = Extract<Read<readonly Listed[]>, { kind: 'read' }>;

// invariant: until a new watch answers, the last devices are kept with their date, those of a watch before it among
// invariant: them, so the page stays mounted. The other devices are replaced as soon as their own list answers.
function keptOf(last: Devices, state: Pending, remote: Rows | undefined): Devices {
    if (last.kind !== 'read') {
        return state;
    }
    const value = remote
        ? [...last.value.filter((one) => one.local), ...peersIn(remote)]
        : last.value;
    return { ...last, value, kept: true, refresh: state };
}

type Drawn = { fleet?: Fresh | undefined; remote?: Rows | undefined; state: Pending };

// invariant: the watch owns the local rows. The list and each detail can fail and recover independently.
function devicesFollowed(link: Link, draw: (now: Drawn, details: Details) => void): Stop {
    const now: Drawn = { state: { kind: 'waiting' } };
    let watching: Stop | undefined;
    let pair: Stop | undefined;
    const pending = new Map<string, Pending>();
    const details = detailsOf(link, status);
    function tell() {
        draw(now, { refresh: pending.values().next().value, shown: details.shown });
    }
    function status(key: string, read?: Pending) {
        if (read?.retry) {
            pending.set(key, read);
        } else {
            pending.delete(key);
        }
        if (now.fleet) {
            tell();
        }
    }
    function renew() {
        watching?.();
        pair?.();
        now.remote = undefined;
        pending.delete('devices.list');
        watching = watch(link, (read) => {
            now.fleet = undefined;
            if (read.kind === 'read') {
                details.update(read.value);
                now.fleet = read;
            } else {
                now.state = read;
            }
            tell();
        });
        pair = peersOf(link, (rows, read) => {
            now.remote = rows;
            status('devices.list', read);
            if (!now.fleet && rows) {
                tell();
            }
        });
    }
    renew();
    const off = link.acts?.heard(renew);
    return () => {
        off?.();
        watching?.();
        pair?.();
        now.fleet = undefined;
        details.update([]);
    };
}

type Details = {
    readonly refresh: Pending | undefined;
    readonly shown: ReadonlyMap<string, Shown>;
};

// invariant: what the window knows is set before any reader hears it, so no act slips in on a list not read again.
export function observed(link: Link, known: Seen): Follow<readonly Device[]> {
    let last: Devices = { kind: 'waiting' };
    const follow: Follow<readonly Device[]> = (heard) =>
        devicesFollowed(link, ({ fleet, remote, state }, { refresh, shown }) => {
            last = fleet
                ? {
                      ...fleet,
                      value: devicesOf(fleet.value, shown, remote),
                      ...(refresh ? { refresh } : {}),
                  }
                : keptOf(last, state, remote);
            known.pending = last.kind === 'read' && last.kept;
            known.peers = remote !== undefined;
            known.devices = last.kind === 'read' ? last.value : known.devices;
            heard(last);
        });
    return shared(follow, link.visibility, () => {
        last = { kind: 'waiting' };
        known.devices = undefined;
        known.peers = false;
        known.pending = false;
    });
}
