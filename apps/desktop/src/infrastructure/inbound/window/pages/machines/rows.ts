import type { Maker } from '../../../../../application/fleet/family.ts';
import type { Call, Device, Machine, Operation } from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import {
    askedBy,
    askingTone,
    deviceState,
    heldBy,
    machineState,
} from '../../../../../application/fleet/rules.ts';
import type { StateWord } from '../../../../../application/fleet/rules.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import type { IconName } from '../../parts/icons.tsx';
import { machineIcon } from '../../parts/machine-icon.ts';
import type { Step } from '../../parts/operation.tsx';
import { followedName } from '../library/title.ts';
import type { Load } from './load.ts';
import { deviceLoad, guestLoad, UNKNOWN } from './loads.ts';
import type { Seen } from './seen.ts';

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

type Spawn = {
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
    readonly maker?: Maker;
    readonly name: string;
    readonly spawn?: Spawn;
    readonly spawned: boolean;
    readonly state: StateWord;
    readonly verb?: Verb;
    // value: why its dot is amber while it runs, said by the dot itself.
    readonly why?: string;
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
    return id === undefined ? '' : followedName(id, seen.library);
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
        label: `Stop ${machine.name}`,
        word: 'Stop',
    };
}

const KINDS: Readonly<Record<string, string>> = {
    linux: 'Linux virtual machine',
    macos: 'macOS virtual machine',
};

const needOf = (seen: Seen, id: string) => {
    const need = seen.needs?.find((one) => one.machine === id)?.text;
    return need === undefined ? {} : { need };
};

// value: a row's state, its dot amber when a need of now or a failing check asks for it, and which one it is.
function askedState(seen: Seen, id: string, state: StateWord): Pick<Row, 'state' | 'why'> {
    const why = askedBy(seen.needs, id, failingOf(seen, id).size > 0);
    const tone = askingTone(state, why !== undefined);
    return { state: { ...state, tone }, ...(why === undefined || tone !== 'warn' ? {} : { why }) };
}

// invariant: a figure kept from before a Mac went away is never drawn in its row, nor in the rows of its machines.
function deviceRow(seen: Seen, device: Device): Row {
    const state = deviceState(device);
    return {
        checks: checkedOf(seen, device.id),
        device: device.id,
        failing: failingOf(seen, device.id),
        head: true,
        id: device.id,
        kind: 'host',
        kindName: 'Device',
        load: state.key === 'away' ? UNKNOWN : deviceLoad(seen, device, state.key === 'running'),
        machinefile: machinefileName(seen, device.machinefile),
        name: device.name,
        ...needOf(seen, device.id),
        spawned: false,
        ...askedState(seen, device.id, state),
    };
}

function machineRow(seen: Seen, device: Device, machine: Machine): Row {
    const operation = heldBy(seen.operations, machine.id);
    const state = machineState(machine, device, operation);
    const on = state.key === 'running' || state.key === 'busy';
    const live = on && machine.power === 'running';
    const spawn = spawnOf(operation, seen.now);
    // invariant: a row whose act was pressed offers none until its word leaves, so nothing is pressed twice.
    const verb =
        machine.doing === undefined ? verbOf(machine, state, operation !== undefined) : undefined;
    return {
        checks: checkedOf(seen, machine.id),
        device: device.id,
        failing: failingOf(seen, machine.id),
        head: false,
        id: machine.id,
        kind: machineIcon(machine, seen.library),
        kindName: KINDS[servedOf(machine.system) ?? ''] ?? 'Virtual machine',
        load: state.key === 'away' ? UNKNOWN : guestLoad(seen, machine, live),
        machinefile: machinefileName(seen, machine.machinefile),
        ...(machine.maker === undefined ? {} : { maker: machine.maker }),
        name: machine.name,
        ...needOf(seen, machine.id),
        ...(spawn === undefined ? {} : { spawn }),
        spawned: machine.power === 'running' && spawnedOf(seen, machine.id),
        ...askedState(seen, machine.id, state),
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
