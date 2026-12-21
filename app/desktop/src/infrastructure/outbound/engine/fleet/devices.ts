import type { Device, Machine } from '../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';
import { brokenAfter, UNSERVED } from '../../../../application/fleet/read.ts';
import { bounded } from '../deadline.ts';
import { shared } from '../visible.ts';
import { retryAfter } from '../watched.ts';
import type { Link } from '../watched.ts';
import { everyOf, heardAt, isObject, textOf, whenAvailable } from './asked.ts';
import type { Listed, Shown } from './listed.ts';
import { shownOf, THIS_DEVICE, watchedOf } from './listed.ts';

function machineOf(listed: Listed, device: string, shown: Shown | undefined): Machine {
    const memory = shown?.memory;
    return {
        address: UNSERVED,
        agent: UNSERVED,
        colour: UNSERVED,
        cpu: UNSERVED,
        cpus: shown?.cpus ?? UNSERVED,
        device,
        disk: listed.disk ?? UNSERVED,
        diskFree: UNSERVED,
        id: listed.id,
        ip: UNSERVED,
        ...(listed.ephemeral === true && listed.state === 'stopped' && shown?.leftover
            ? { leftover: shown.leftover }
            : {}),
        life: listed.ephemeral === true ? 'temporary' : 'kept',
        machinefile: UNSERVED,
        memory: memory === undefined ? UNSERVED : memory / 1024,
        name: listed.name,
        power: listed.state,
        purpose: UNSERVED,
        system: UNSERVED,
        up: UNSERVED,
        user: UNSERVED,
    };
}

function deviceOf(id: string, name: string, local: boolean, machines: Device['machines']): Device {
    return {
        address: UNSERVED,
        cpu: UNSERVED,
        cpus: UNSERVED,
        disk: UNSERVED,
        diskFree: UNSERVED,
        id,
        kept: UNSERVED,
        lastSeen: UNSERVED,
        local,
        machinefile: UNSERVED,
        machines,
        memory: UNSERVED,
        model: UNSERVED,
        name,
        purpose: UNSERVED,
        reach: local ? 'ok' : UNSERVED,
        system: UNSERVED,
        up: UNSERVED,
        user: UNSERVED,
        version: UNSERVED,
    };
}

// invariant: the window's calls reach the engine of this device alone: `far: true` on a call says a paired Mac may ask
// it of this one (core/extension/command.ts, `far`), never that this window reaches a paired device, and the fleet's
// input names no device. So this device carries the machines the watch tells, and each paired device of devices.list
// is drawn with its machines unserved.
function devicesOf(
    fleet: readonly Listed[],
    shown: ReadonlyMap<string, Shown>,
    paired: readonly string[],
    linked: readonly string[],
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

// value: how long a watch the engine refused waits before it is asked again, in milliseconds: a refusal, such as a Mac
// value: with no hypervisor installed, is no failure of the moment, so it is never asked again every few seconds, and a
// value: repair made since outside the window is still seen within the minute; one made by an act of the window is
// value: seen at its answer.
export const REFUSED_BREAK = 60_000;

// value: what a devices follow holds for its whole life: who it tells, what it last told, the fleet and the paired
// value: devices last read, each machine's detail and the state it was asked at, whether it waits out a refusal, and
// value: how to stop what it asked.
type Held = {
    readonly asked: Map<string, Listed>;
    broken: number;
    fleet: readonly Listed[] | undefined;
    readonly hangs: (() => void)[];
    readonly heard: (read: Read<readonly Device[]>) => void;
    last: Read<readonly Device[]>;
    readonly link: Link;
    paired: readonly string[];
    linked: readonly string[];
    stopPair: () => void;
    readonly shown: Map<string, Shown>;
    stopped: boolean;
    wait: () => void;
    watching: () => void;
};

function tell(held: Held, read: Read<readonly Device[]>): void {
    if (!held.stopped) {
        held.last = read;
        held.heard(read);
    }
}

function draw(held: Held): void {
    if (held.fleet !== undefined && held.broken === 0) {
        tell(held, {
            at: heardAt(held.link),
            kept: false,
            kind: 'read',
            value: devicesOf(held.fleet, held.shown, held.paired, held.linked),
        });
    }
}

function show(held: Held, machines: readonly Listed[]): void {
    for (const one of machines) {
        if (
            (one.kind !== THIS_DEVICE && held.asked.get(one.id)?.state !== one.state) ||
            (one.kind !== THIS_DEVICE && held.asked.get(one.id)?.ephemeral !== one.ephemeral)
        ) {
            held.asked.set(one.id, one);
            held.shown.delete(one.id);
            const asked = { call: 'machines.show', input: { name: one.id }, word: {} };
            held.hangs.push(
                whenAvailable(held.link, asked, (told) => {
                    if (held.asked.get(one.id) !== one) {
                        return;
                    }
                    const detail = shownOf(told, one.id);
                    if (detail !== undefined) {
                        held.shown.set(one.id, detail);
                        draw(held);
                    }
                }),
            );
        }
    }
}

function open(held: Held): void {
    let ended = false;
    held.fleet = undefined;
    held.watching = bounded<NonNullable<ReturnType<typeof watchedOf>>>(
        held.link.timer,
        (answer) =>
            held.link.transport('machines.watch', {}, (line) => {
                const read = held.stopped || ended ? undefined : watchedOf(line);
                if (read !== undefined) {
                    answer(read);
                }
            }),
        (read) => {
            if ('broke' in read) {
                ended = true;
                held.watching();
                held.broken += 1;
                tell(held, brokenAfter(held.last, read.broke));
                const after = 'refused' in read ? REFUSED_BREAK : retryAfter(held.broken);
                held.wait = held.link.timer.after(after, () => {
                    open(held);
                });
                return;
            }
            held.broken = 0;
            held.fleet = read.fleet;
            for(const id of held.asked.keys()){
                if(!read.fleet.some(one=>one.id===id)){held.asked.delete(id);held.shown.delete(id);}
            }
            show(held,read.fleet);
            draw(held);
        },
        {
            report: (read) => {
                tell(held, read);
            },
        },
    );
    if (ended) {
        held.watching();
    }
}

function pair(held: Held): void {
    held.stopPair();
    held.stopPair = whenAvailable(
        held.link,
        { call: 'devices.list', input: {}, word: {} },
        (told) => {
            const rows =
                told.kind === 'answer' && isObject(told.answer)
                    ? everyOf(told.answer.devices, (row) => textOf(row, 'name'))
                    : undefined;
            if (rows !== undefined) {
                held.paired = rows;
                held.linked =
                    told.kind === 'answer' && isObject(told.answer)
                        ? (everyOf(told.answer.linked, (row) => textOf(row, 'name')) ?? [])
                        : [];
                draw(held);
            }
        },
    );
}

// invariant: an act can change a quiet fleet or repair a refused watch. Never wait out the backoff after one.
function reopened(held: Held): void {
    if (!held.stopped) {
        held.watching();
        held.wait();
        open(held);
    }
}

// invariant: a broken watch keeps the devices it last reported. Only a state change asks for detail again.
export function devicesFollowed(link: Link): Follow<readonly Device[]> {
    return (heard) => {
        const held: Held = {
            asked: new Map(),
            broken: 0,
            fleet: undefined,
            hangs: [],
            heard,
            last: { kind: 'waiting' },
            link,
            paired: [],
            linked: [],
            stopPair: () => undefined,
            shown: new Map(),
            stopped: false,
            wait: () => undefined,
            watching: () => undefined,
        };
        open(held);
        pair(held);
        const deaf =
            link.acts?.heard(() => {
                reopened(held);
                pair(held);
            }) ?? (() => undefined);
        return () => {
            deaf();
            held.stopped = true;
            held.stopPair();
            held.wait();
            held.watching();
            for (const hang of held.hangs) {
                hang();
            }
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
