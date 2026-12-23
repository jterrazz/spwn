import type { EngineLine } from '../gateway/engine.ts';
import type { Device, LibraryEntry, Machine, MachineChecks, Need, Operation } from './model.ts';
import { isUnserved, servedOf } from './read.ts';
import { day, plural } from './said.ts';

export const creationSource = (entry: LibraryEntry): boolean =>
    entry.kind === 'machinefile' || entry.kind === 'image';

export type Tone = 'busy' | 'off' | 'ok' | 'warn';

// value: a state as one word and its tone (F1 A): `silent` when it is normal, drawn as its dot alone, its word kept for
// value: the tooltip and the accessible name.
export type StateWord = {
    readonly key: 'away' | 'busy' | 'other' | 'running' | 'silent' | 'stopped';
    readonly label: string;
    readonly silent: boolean;
    readonly sub?: string;
    readonly tone: Tone;
};

// invariant: what runs and waits for someone, by a need of now or a check that fails, is amber wherever its dot is.
export const askingTone = (state: StateWord, asks: boolean): Tone =>
    asks && state.tone === 'ok' ? 'warn' : state.tone;

// value: why a place asks for someone: its first need of now, or a check that fails.
export function askedBy(
    needs: readonly Need[] | undefined,
    id: string,
    failing: boolean,
): string | undefined {
    const need = needs?.find((one) => one.band === 'now' && one.machine === id)?.text;
    return need ?? (failing ? 'a check fails' : undefined);
}

// invariant: a Mac that does not answer is said in one word with one date, the same on every page.
export const awayOf = (device: Device): string => {
    const seen = servedOf(device.lastSeen);
    const never = device.linked === true ? 'Not answering' : 'Away';
    return seen === undefined ? never : `Away since ${day(seen)}`;
};

// invariant: a linked Mac that answers is on, but no machine is made or opened on it from here.
export const spawnsOn = (device: Device): boolean =>
    servedOf(device.reach) === 'ok' && device.linked !== true;

// value: what to look at on a Mac that is away, before it is tried again.
const LOOK = 'Check that it is on, awake and connected to the network, then try again.';

export function deviceState(device: Device): StateWord {
    if (isUnserved(device.reach)) {
        const label = device.linked === true ? 'Not checked' : '—';
        return { key: 'other', label, silent: false, tone: 'off' };
    }
    return device.reach === 'ok'
        ? { key: 'running', label: 'Online', silent: true, tone: 'ok' }
        : {
              key: 'away',
              label: awayOf(device),
              silent: false,
              sub: LOOK,
              tone: 'off',
          };
}

// invariant: a machine reads its device first: on a device that does not answer it is away, whatever it was;
// then an operation running on it names it; then its power, then its agent.
export function machineState(machine: Machine, device: Device, operation?: Operation): StateWord {
    if (device.reach === 'away') {
        return {
            key: 'away',
            label: awayOf(device),
            silent: false,
            sub: `${device.name} is away. ${LOOK}`,
            tone: 'off',
        };
    }
    if (operation !== undefined && operation.ended === undefined) {
        return { key: 'busy', label: operation.label, silent: false, tone: 'busy' };
    }
    if (machine.power === 'stopped') {
        return { key: 'stopped', label: 'Stopped', silent: false, tone: 'off' };
    }
    if (machine.power === 'starting') {
        return { key: 'busy', label: 'Starting…', silent: false, tone: 'busy' };
    }
    if (machine.power !== 'running') {
        const word = machine.power;
        return {
            key: 'other',
            label: `${word.charAt(0).toUpperCase()}${word.slice(1)}`,
            silent: false,
            tone: 'off',
        };
    }
    if (machine.agent === 'silent') {
        return { key: 'silent', label: 'Not answering', silent: false, tone: 'warn' };
    }
    return { key: 'running', label: 'Running', silent: true, tone: 'ok' };
}

// value: one row of the Health matrix: a check, or a machine's programs as one, with the machines it passes, fails
// value: and cannot be checked on, and the Machinefiles that declare it.
export type CheckRow = {
    readonly area: string;
    readonly fail: ReadonlySet<string>;
    readonly key: string;
    readonly machinefiles: ReadonlySet<string>;
    readonly name: string;
    readonly pass: ReadonlySet<string>;
    readonly unread: ReadonlySet<string>;
};

type Building = {
    area: string;
    fail: Set<string>;
    key: string;
    machinefiles: Set<string>;
    name: string;
    pass: Set<string>;
    unread: Set<string>;
};

// invariant: a cell is one check on one machine and a machine's programs are one cell, failing when one program fails;
// a cell that fails is not also passed or unread, and one unread is not passed. Rows sort failing first, then can't
// check, then by area.
export function checkRows(fleet: readonly MachineChecks[]): readonly CheckRow[] {
    const rows = new Map<string, Building>();
    for (const one of fleet) {
        for (const check of one.checks) {
            const key = check.area === 'Programs' ? 'programs' : check.id;
            const row = rows.get(key) ?? {
                area: check.area,
                fail: new Set<string>(),
                key,
                machinefiles: new Set<string>(),
                name: key === 'programs' ? 'Programs at their declared version' : check.name,
                pass: new Set<string>(),
                unread: new Set<string>(),
            };
            rows.set(key, row);
            row.machinefiles.add(one.machinefile);
            const into =
                check.state === 'fail' ? row.fail : check.state === 'pass' ? row.pass : row.unread;
            into.add(one.machine);
        }
    }
    for (const row of rows.values()) {
        for (const machine of row.fail) {
            row.pass.delete(machine);
            row.unread.delete(machine);
        }
        for (const machine of row.unread) {
            row.pass.delete(machine);
        }
    }
    return [...rows.values()].toSorted(
        (a, b) =>
            b.fail.size - a.fail.size ||
            b.unread.size - a.unread.size ||
            a.area.localeCompare(b.area),
    );
}

// value: the fleet's checks summed by the counting rule: cells passing and failing, the machines a check fails on,
// value: the machines none of whose checks can be read, and the one line the Checks tile and Health's head say.
export type Health = {
    readonly fail: number;
    readonly failing: number;
    readonly line: string;
    readonly pass: number;
    readonly total: number;
    readonly unchecked: number;
};

export function healthOf(fleet: readonly MachineChecks[]): Health {
    const rows = checkRows(fleet);
    const failingOn = new Set(rows.flatMap((row) => [...row.fail]));
    const pass = rows.reduce((sum, row) => sum + row.pass.size, 0);
    const fail = rows.reduce((sum, row) => sum + row.fail.size, 0);
    const unchecked = fleet.filter(
        (one) => one.checks.length > 0 && one.checks.every((check) => check.state === 'unread'),
    ).length;
    const wholly = new Set(
        fleet
            .filter((one) => one.checks.every((check) => check.state === 'unread'))
            .map((one) => one.machine),
    );
    const missing = rows.reduce(
        (sum, row) => sum + [...row.unread].filter((machine) => !wholly.has(machine)).length,
        0,
    );
    const said =
        fail > 0
            ? `${plural(fail, 'check')} fail${fail > 1 ? '' : 's'} on ${plural(failingOn.size, 'machine')}`
            : pass === 0
              ? 'No checks read yet'
              : missing > 0
                ? 'No check fails'
                : 'Every check passes';
    return {
        fail,
        failing: failingOn.size,
        line: [
            said,
            ...(missing > 0
                ? [`${plural(missing, 'check')} ${missing > 1 ? 'have' : 'has'} no result`]
                : []),
            ...(unchecked > 0 ? [`${plural(unchecked, 'machine')} can't be checked`] : []),
        ].join(' · '),
        pass,
        total: pass + fail,
        unchecked,
    };
}

// value: the needs as the Command post shows them: the now band in its order, then soon and can wait, which fold
// value: into "and N later".
export type Ordered = {
    readonly later: number;
    readonly now: readonly Need[];
    readonly soon: readonly Need[];
    readonly wait: readonly Need[];
};

export function needsOf(needs: readonly Need[]): Ordered {
    const now = needs.filter((one) => one.band === 'now');
    const soon = needs.filter((one) => one.band === 'will');
    const wait = needs.filter((one) => one.band === 'wait');
    return { later: soon.length + wait.length, now, soon, wait };
}

export type Pose = 'breath' | 'fill' | 'look' | 'sleep';

// invariant: the ghost fills while an operation other than a spawn runs (a spawn shows on its row), looks when the now
// band is not empty, breathes when only later needs exist, and sleeps when nothing waits.
export function ghostPose(operations: readonly Operation[], needs: readonly Need[]): Pose {
    if (operations.some((one) => one.ended === undefined && !one.spawn)) {
        return 'fill';
    }
    if (needs.some((one) => one.band === 'now')) {
        return 'look';
    }
    return needs.length > 0 ? 'breath' : 'sleep';
}

const ENGINE_WORDS: Readonly<Record<EngineLine['state'], string>> = {
    absent: 'No engine answers',
    connecting: 'Engine connecting',
    demo: 'Demo',
    incompatible: 'Engine incompatible',
    judging: 'Engine connecting',
    running: 'Engine ready',
    stopped: 'Engine stopped',
    unread: 'Engine unread',
};

// value: the ghost's name and tooltip: the engine's state, its version when it says one, and the needs of the now band.
export function engineName(line: EngineLine, now: number): string {
    const version =
        line.state === 'running' && line.version !== undefined ? ` · ${line.version}` : '';
    const needs = now > 0 ? ` · ${now} need${now === 1 ? 's' : ''} you` : '';
    return `${ENGINE_WORDS[line.state]}${version}${needs}`;
}

/** The line of an engine nobody answers. */
export type Absent = Extract<EngineLine, { readonly state: 'absent' }>;

// invariant: an engine nobody answers is said with where and why, in the words its line carries; only a line that
// invariant: carries none says to reopen the app, which alone starts its engine (plan amendments 125 and 140 (a)).
export function absentSaid(line: Absent, app: string): string {
    return line.at === undefined
        ? `No engine is installed on this Mac. Open ${app} to install it.`
        : `No engine answers at ${line.at}. ${line.unplaced ?? `Quit and reopen ${app} to start it.`}`;
}

// value: the free memory of a device in GB: its memory, less what is kept for macOS and what its running machines
// value: and the ones an operation holds take; unmeasured when one of those is not served.
export function freeMemory(device: Device, operations: readonly Operation[]): number | undefined {
    const [memory, kept, machines] = [
        servedOf(device.memory),
        servedOf(device.kept),
        servedOf(device.machines),
    ];
    if (memory === undefined || kept === undefined || machines === undefined) {
        return undefined;
    }
    let held = 0;
    for (const machine of machines) {
        const busy = operations.some((one) => one.target === machine.id && one.ended === undefined);
        if (machine.power === 'running' || busy) {
            const size = servedOf(machine.memory);
            if (size === undefined) {
                return undefined;
            }
            held += size;
        }
    }
    return memory - kept - held;
}
