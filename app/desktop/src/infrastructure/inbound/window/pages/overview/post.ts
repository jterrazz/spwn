import type { Slot } from '@spwn/components/graphite';

import type {
    Device,
    JournalEntry,
    LibraryEntry,
    Machine,
    MachineChecks,
    Need,
    Operation,
    Rules,
} from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { askedBy, awayOf, freeMemory, healthOf } from '../../../../../application/fleet/rules.ts';
import { ago, gb, percent, plural, stamp } from '../../../../../application/fleet/said.ts';
import type { IconName } from '../../parts/icons.tsx';
import { lastNight } from '../journal/lines.ts';
import { identity } from '../library/title.ts';
import { capitalised, jobName } from './said.ts';

// value: how much older than the checks a list is before its own time is said.
const MINUTE = 60_000;

export function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: a value read and served, or none while it is waiting, unread or not served by its source.
export function served<T>(read: Read<Served<T>>): T | undefined {
    const value = valueOf(read);
    return value === undefined || isUnserved(value) ? undefined : value;
}

// value: whether a place asks for someone, by the needs and the checks the page has read.
export function asking(
    needs: Read<readonly Need[]>,
    results: Read<Served<readonly MachineChecks[]>>,
): (id: string) => boolean {
    const failing = new Set(
        (served(results) ?? [])
            .filter((one) => one.checks.some((check) => check.state === 'fail'))
            .map((one) => one.machine),
    );
    return (id) => askedBy(valueOf(needs), id, failing.has(id)) !== undefined;
}

// value: a tile of the Command post's summary (H2 A): its figure and what it is out of, its bar, and its one line;
// value: `measured: false` when its read is not served, drawn as its sentence alone, with no figure and no bar.
export type Tile =
    | {
          readonly high: boolean;
          readonly line: string;
          readonly measured: true;
          readonly of: string;
          readonly share: number;
          readonly value: number;
      }
    | { readonly measured: false; readonly said: string };

// invariant: the Checks tile counts cells as the Health matrix does: its fraction is passing cells over passing and
// failing ones, its bar amber once one fails, and the machines that cannot be checked are said apart, in its line.
export function checksTile(health: readonly MachineChecks[] | undefined): Tile {
    if (health === undefined) {
        return { measured: false, said: 'The checks are not read yet.' };
    }
    const summed = healthOf(health);
    if (summed.total === 0) {
        return {
            measured: false,
            said: health.some((one) => one.checks.length > 0)
                ? 'No results available'
                : 'No checks',
        };
    }
    return {
        high: summed.fail > 0,
        line: summed.line,
        measured: true,
        of: `/ ${String(summed.total)} pass`,
        share: summed.total === 0 ? 0 : summed.pass / summed.total,
        value: summed.pass,
    };
}

// invariant: the Rules tile counts the rules on, and its line says last night's actions from the journal, or that the
// invariant: journal is not read yet.
export function rulesTile(
    rules: Rules | undefined,
    journal: readonly JournalEntry[] | undefined,
    now: number,
): Tile {
    if (rules === undefined) {
        return { measured: false, said: 'The rules are not read yet.' };
    }
    const on = rules.rules.filter((rule) => rule.on).length;
    const night = journal?.filter(lastNight(now));
    const retried = night?.filter((entry) => entry.result === 'retried').length ?? 0;
    const line =
        night === undefined
            ? 'Last night is not read yet'
            : capitalised(
                  `last night ${plural(night.length, 'action')}${retried > 0 ? `, ${String(retried)} retried` : ''}`,
              );
    return {
        high: false,
        line,
        measured: true,
        of: `/ ${String(rules.rules.length)} on`,
        share: rules.rules.length === 0 ? 0 : on / rules.rules.length,
        value: on,
    };
}

// value: every computer of the fleet counted once: each device, and each machine it serves.
export function everyOne(devices: readonly Device[]): number {
    return devices.reduce((sum, device) => sum + 1 + (servedOf(device.machines)?.length ?? 0), 0);
}

// value: when the fleet's checks were last read: the latest instant any check was read at.
export function lastCheck(health: readonly MachineChecks[] | undefined): number | undefined {
    const instants = (health ?? []).flatMap(
        (one) => one.at ?? one.checks.map((check) => check.at).filter((at) => at > 0),
    );
    return instants.length === 0 ? undefined : Math.max(...instants);
}

// invariant: the calm verdict rests on the checks and on an empty list of needs: it is as old as the older of them. The
// invariant: time of the list is when it was read, never when a fact of it was checked, so it is said in its own words.
export function verdictAge(
    health: readonly MachineChecks[] | undefined,
    needs: Read<unknown>,
    now: number,
): string {
    const checked = lastCheck(health);
    return checked !== undefined && needs.kind === 'read' && needs.at < checked - MINUTE
        ? `List read at ${stamp(needs.at, now)}`
        : lastChecked(checked, now);
}

export function checkedAgo(at: number | undefined, now: number): string {
    return at === undefined ? '—' : ago(now - at, now);
}

// value: the calm verdict's second line: when the fleet's checks were last read, or that none is read yet.
export function lastChecked(at: number | undefined, now: number): string {
    return at === undefined ? 'No check is read yet' : `Last check ${ago(now - at, now)}`;
}

// value: one segment of a device's room: a running machine, its share of the device's memory and its colour slot.
export type Segment = { readonly name: string; readonly share: number; readonly slot: Slot };

// value: a device's card (F4 A): its name, what its name's tooltip says, the free memory or its as-of, its running
// value: machines as shares, and the share kept for macOS.
export type Room = {
    readonly free?: string;
    readonly measured: boolean;
    readonly id: string;
    readonly kept?: { readonly name: string; readonly share: number };
    readonly label: string;
    readonly name: string;
    readonly segments: readonly Segment[];
    readonly stale: boolean;
    readonly vitals: string;
};

const SLOTS: Readonly<Record<string, Slot>> = {
    '--k1': 'k1',
    '--k2': 'k2',
    '--k3': 'k3',
    '--k4': 'k4',
    '--rest': 'rest',
};

function slotOf(machine: Machine): Slot {
    return SLOTS[servedOf(machine.colour) ?? '--rest'] ?? 'rest';
}

function holds(machine: Machine, operations: readonly Operation[]): boolean {
    return (
        machine.power === 'running' ||
        operations.some((one) => one.target === machine.id && one.ended === undefined)
    );
}

function segmentsOf(
    device: Device,
    operations: readonly Operation[],
    memory: number,
): readonly Segment[] {
    return (servedOf(device.machines) ?? []).flatMap((machine) => {
        const size = servedOf(machine.memory);
        if (!holds(machine, operations) || size === undefined) {
            return [];
        }
        return [
            {
                name: `${machine.id} · ${gb(size)}`,
                share: size / memory,
                slot: slotOf(machine),
            },
        ];
    });
}

function vitalsOf(device: Device, operations: readonly Operation[]): string {
    if (device.reach === 'away') {
        return awayOf(device);
    }
    const cpu = servedOf(device.cpu);
    const disk = servedOf(device.diskFree);
    const running = (servedOf(device.machines) ?? []).filter(
        (machine) => machine.power === 'running' || holds(machine, operations),
    ).length;
    return [
        `CPU ${cpu === undefined ? '—' : percent(cpu)}`,
        `disk ${disk === undefined ? '—' : `${gb(disk)} free`}`,
        `${plural(running, 'machine')} running`,
    ].join(' · ');
}

// value: what a device card says to a screen reader when its free memory was not read; the page says why once.
export const UNREAD_MEMORY = 'free memory not read';

// invariant: a device that does not answer says since when, and nothing it last had; a room whose memory is not served
// invariant: has no figure and draws no bar.
export function roomOf(device: Device, operations: readonly Operation[]): Room {
    const memory = servedOf(device.memory);
    const kept = servedOf(device.kept);
    const away = device.reach === 'away';
    const free = away ? undefined : freeMemory(device, operations);
    const said = away ? awayOf(device) : free === undefined ? undefined : `${gb(free)} memory free`;
    return {
        ...(said === undefined ? {} : { free: said }),
        id: device.id,
        ...(memory === undefined || kept === undefined
            ? {}
            : { kept: { name: `kept for macOS · ${gb(kept)}`, share: kept / memory } }),
        label: `${device.name}: ${said ?? UNREAD_MEMORY}`,
        measured: memory !== undefined,
        name: device.name,
        segments: memory === undefined ? [] : segmentsOf(device, operations, memory),
        stale: away,
        vitals: vitalsOf(device, operations),
    };
}

// value: a proven job of the Library as the Command post's tile draws it: its icon, its job's name, and the name and
// value: system its accessible name says.
export type Job = {
    readonly icon: IconName;
    readonly id: string;
    readonly label: string;
    readonly name: string;
};

const JOB_ICONS: Readonly<Record<string, IconName>> = {
    bug: 'bug',
    calc: 'calc',
    chart: 'chart',
    code: 'code',
    film: 'film',
    headset: 'headset',
    pen: 'pen',
    scale: 'scale',
    search: 'search',
    server: 'server',
    servercog: 'servercog',
    telescope: 'telescope',
    term: 'term',
    usersearch: 'usersearch',
    wrench: 'wrench',
};

function iconOf(entry: LibraryEntry): IconName {
    return JOB_ICONS[servedOf(entry.icon) ?? 'cube'] ?? 'cube';
}

// invariant: the Command post offers the jobs a real spawn proves, in the Library's order; on a source that does not
// say which are proven it offers none, never a guess.
export function jobsOf(library: readonly LibraryEntry[]): readonly Job[] {
    return library
        .filter((entry) => servedOf(entry.proof) === 'proven')
        .map((entry) => {
            const system = servedOf(entry.system);
            const word = system === undefined ? '' : `, ${system === 'macos' ? 'macOS' : 'Linux'}`;
            return {
                icon: iconOf(entry),
                id: entry.id,
                label: `${entry.name}${word}`,
                name:
                    servedOf(entry.shipped) === undefined
                        ? identity(entry).title
                        : jobName(entry.name),
            };
        });
}
