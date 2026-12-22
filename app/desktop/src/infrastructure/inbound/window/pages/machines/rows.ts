import type {
    Call,
    Device,
    LibraryEntry,
    Machine,
    MachineChecks,
    Metric,
    Need,
    Operation,
    Series,
} from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { deviceState, freeMemory, machineState } from '../../../../../application/fleet/rules.ts';
import type { StateWord } from '../../../../../application/fleet/rules.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { latest, overloadNeeded } from '../../parts/activity.ts';
import type { IconName } from '../../parts/icons.tsx';
import { machineIcon } from '../../parts/machine-icon.ts';
import type { Step } from '../../parts/operation.tsx';
import { cpuOf, diskOf, gauge, MEMORY_HIGH } from './load.ts';
import type { Load } from './load.ts';

// value: what the Machines page is drawn from: the fleet's reads as they were last answered; `health` is undefined
// value: while it is not read, and `usage` answers a series only when the source serves it.
export type Seen = {
    readonly devices: readonly Device[];
    readonly health: Served<readonly MachineChecks[]> | undefined;
    readonly library: readonly LibraryEntry[];
    readonly needs?: readonly Need[];
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly usage: (id: string, metric: Metric) => Series | undefined;
};

export type Checked =
    | {
          readonly failing: boolean;
          readonly kind: 'count';
          readonly pass: number;
          readonly total: number;
      }
    | { readonly kind: 'checking' }
    | { readonly kind: 'none' }
    | { readonly kind: 'unmeasured' }
    | { readonly kind: 'unread' };

export type Verb = {
    readonly busy: boolean;
    readonly call: Call;
    readonly icon: IconName;
    readonly label?: string;
    readonly word: string;
};

export type Spawn = {
    readonly at: number;
    readonly label: string;
    readonly running: number;
    readonly steps: readonly Step[];
};

// value: one row of the Machines page: a device, as its card's head, or one of its machines.
export type Row = {
    readonly checks: Checked;
    readonly device: string;
    readonly failing: ReadonlySet<string>;
    readonly head: boolean;
    readonly id: string;
    readonly kind: IconName;
    readonly kindName: string;
    readonly need?: string;
    readonly load: Load;
    readonly machinefile: string;
    readonly name: string;
    readonly spawn?: Spawn;
    readonly spawned: boolean;
    readonly state: StateWord;
    readonly verb?: Verb;
};

// value: how long after a spawn completed its machine's dot still ripples, as the demo's justSpawned.
const RIPPLE_MS = 1200;

function checkedOf(seen: Seen, id: string): Checked {
    if (seen.health === undefined || isUnserved(seen.health)) {
        return { kind: 'unmeasured' };
    }
    const checks = seen.health.find((one) => one.machine === id)?.checks;
    if (checks === undefined) {
        return { kind: 'unmeasured' };
    }
    if (checks.some((one) => one.state === 'checking')) {
        return { kind: 'checking' };
    }
    if (checks.length === 0) {
        return { kind: 'none' };
    }
    if (checks.every((one) => one.state === 'unread')) {
        return { kind: 'unread' };
    }
    const fail = checks.filter((one) => one.state === 'fail').length;
    const pass = checks.filter((one) => one.state === 'pass').length;
    return { failing: fail > 0, kind: 'count', pass, total: checks.length };
}

function failingOf(seen: Seen, id: string): ReadonlySet<string> {
    if (seen.health === undefined || isUnserved(seen.health)) {
        return new Set();
    }
    const checks = seen.health.find((one) => one.machine === id)?.checks ?? [];
    return new Set(
        checks
            .filter((one) => one.state === 'fail')
            .map((one) => (one.area === 'Programs' ? 'programs' : one.id)),
    );
}

function machinefileName(seen: Seen, file: Served<string>): string {
    const id = servedOf(file);
    return seen.library.find((entry) => entry.id === id)?.name ?? id ?? '';
}

function spawnOf(operation: Operation | undefined, now: number): Spawn | undefined {
    if (operation === undefined || !operation.spawn) {
        return undefined;
    }
    // value: an unserved usual time weighs its segment as one share; it never measures progress.
    const steps = operation.steps.map((step) => ({
        name: step.name,
        usually: servedOf(step.usual) ?? 1,
    }));
    const started = servedOf(operation.stepStarted);
    const usual = servedOf(operation.steps[operation.step]?.usual);
    // invariant: the current segment fills only from a served start and a served usual time; otherwise it stays empty.
    const running = started === undefined || usual === undefined ? 0 : (now - started) / usual;
    return { at: operation.step, label: operation.label, running, steps };
}

function spawnedOf(seen: Seen, id: string): boolean {
    return seen.operations.some(
        (one) =>
            one.spawn &&
            one.target === id &&
            one.ended !== undefined &&
            one.step >= one.steps.length &&
            seen.now - one.ended < RIPPLE_MS,
    );
}

// invariant: a row's verb follows its state: none on a device or an unreachable machine, Start when stopped, Restart
// when it does not answer, Stop otherwise; closed while an operation runs on it.
function verbOf(machine: Machine, state: StateWord, busy: boolean): undefined | Verb {
    if (state.key === 'away') {
        return undefined;
    }
    if (state.key === 'stopped') {
        return {
            busy,
            call: { inputs: { name: machine.id }, name: 'machines.start' },
            icon: 'play',
            word: 'Start',
        };
    }
    if (state.key === 'silent') {
        return {
            busy,
            call: { inputs: { name: machine.id }, name: 'machines.restart' },
            icon: 'redo',
            word: 'Restart',
        };
    }
    return {
        busy,
        call: { inputs: { names: [machine.id] }, name: 'machines.stop' },
        icon: 'stop',
        label: `Stop ${machine.id}`,
        word: 'Stop',
    };
}

const KINDS: Readonly<Record<string, string>> = {
    linux: 'Linux virtual machine',
    macos: 'macOS virtual machine',
};

const loadOf = (seen: Seen, id: string) =>
    cpuOf(seen.usage(id, 'cpu'), overloadNeeded(seen.needs ?? [], id));

const needOf = (seen: Seen, id: string) => {
    const need = seen.needs?.find((one) => one.machine === id)?.text;
    return need === undefined ? {} : { need };
};

function deviceRow(seen: Seen, device: Device): Row {
    const state = deviceState(device);
    const on = state.key === 'running';
    const free = freeMemory(device, seen.operations);
    const live = seen.usage(device.id, 'memory');
    const memory = servedOf(device.memory) ?? live?.max;
    const disk = live?.disk;
    return {
        checks: checkedOf(seen, device.id),
        device: device.id,
        failing: failingOf(seen, device.id),
        head: true,
        id: device.id,
        kind: 'host',
        kindName: 'Device',
        load: {
            cpu: on ? loadOf(seen, device.id) : undefined,
            disk: diskOf(disk?.total ?? device.disk, disk?.free ?? device.diskFree),
            memory: on
                ? gauge(
                      free === undefined || memory === undefined ? latest(live) : memory - free,
                      memory,
                      MEMORY_HIGH,
                  )
                : undefined,
        },
        machinefile: machinefileName(seen, device.machinefile),
        name: device.name,
        ...needOf(seen, device.id),
        spawned: false,
        state,
    };
}

function guestLoad(seen: Seen, machine: Machine, live: boolean): Row['load'] {
    const disk = seen.usage(machine.id, 'cpu')?.disk;
    return {
        cpu: live ? loadOf(seen, machine.id) : undefined,
        disk: diskOf(disk?.total ?? machine.disk, disk?.free ?? machine.diskFree),
        memory: live
            ? gauge(latest(seen.usage(machine.id, 'memory')), servedOf(machine.memory), MEMORY_HIGH)
            : undefined,
    };
}

function machineRow(seen: Seen, device: Device, machine: Machine): Row {
    const operation = seen.operations.find(
        (one) => one.target === machine.id && one.ended === undefined,
    );
    const state = machineState(machine, device, operation);
    const on = state.key === 'running' || state.key === 'busy';
    const live = on && machine.power === 'running';
    const spawn = spawnOf(operation, seen.now);
    const verb = verbOf(machine, state, operation !== undefined);
    return {
        checks: checkedOf(seen, machine.id),
        device: device.id,
        failing: failingOf(seen, machine.id),
        head: false,
        id: machine.id,
        kind: machineIcon(machine, seen.library),
        kindName: KINDS[servedOf(machine.system) ?? ''] ?? 'Virtual machine',
        load: guestLoad(seen, machine, live),
        machinefile: machinefileName(seen, machine.machinefile),
        name: machine.name,
        ...needOf(seen, machine.id),
        ...(spawn === undefined ? {} : { spawn }),
        spawned: spawnedOf(seen, machine.id),
        state,
        ...(verb === undefined ? {} : { verb }),
    };
}

// value: the Machines head's count: one machine, or many, in words.
export function countOf(count: number): string {
    return plural(count, 'machine');
}

// value: every device as its card's head, then its machines, in the order the fleet reads them.
export function rowsOf(seen: Seen): readonly Row[] {
    return seen.devices.flatMap((device) => [
        deviceRow(seen, device),
        ...(servedOf(device.machines) ?? []).map((machine) => machineRow(seen, device, machine)),
    ]);
}
