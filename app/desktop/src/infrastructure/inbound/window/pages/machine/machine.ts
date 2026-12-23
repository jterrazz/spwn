import { resolveLevel } from '../../../../../application/fleet/levels.ts';
import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type {
    Call,
    Device,
    Extension,
    LibraryEntry,
    Machine,
    MachineChecks,
    Operation,
} from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { deviceState, machineState, spawnsOn } from '../../../../../application/fleet/rules.ts';
import type { StateWord } from '../../../../../application/fleet/rules.ts';
import { gb, NB, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { IconName } from '../../parts/icons.tsx';
import { applyCallOf } from '../../tabs/machinefile/picked.ts';
import type { Differ } from '../../tabs/machinefile/picked.ts';
import { followedName } from '../library/title.ts';

// value: what a machine's page is about: a device of the owner's, or a machine on one, with its device.
export type Seat =
    | { readonly device: Device; readonly kind: 'device' }
    | { readonly device: Device; readonly kind: 'machine'; readonly machine: Machine };

export function seatOf(devices: readonly Device[], id: string): Seat | undefined {
    for (const device of devices) {
        if (device.id === id) {
            return { device, kind: 'device' };
        }
        const machine = (servedOf(device.machines) ?? []).find((one) => one.id === id);
        if (machine !== undefined) {
            return { device, kind: 'machine', machine };
        }
    }
    return undefined;
}

export const idOf = (seat: Seat): string =>
    seat.kind === 'device' ? seat.device.id : seat.machine.id;

export const nameOf = (seat: Seat): string =>
    seat.kind === 'device' ? seat.device.name : seat.machine.name;

export const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

export const runningOn = (operations: readonly Operation[], id: string): Operation | undefined =>
    operations.find((one) => one.target === id && one.ended === undefined);

export function stateOf(seat: Seat, operation: Operation | undefined): StateWord {
    return seat.kind === 'device'
        ? deviceState(seat.device)
        : machineState(seat.machine, seat.device, operation);
}

// value: whether the place answers and runs: a device that answers, or a running machine on one.
export function isRunning(seat: Seat): boolean {
    if (seat.device.reach !== 'ok') {
        return false;
    }
    return seat.kind === 'device' ? spawnsOn(seat.device) : seat.machine.power === 'running';
}

export type Fact =
    | { readonly kind: 'link'; readonly label: string; readonly route: Route }
    | { readonly kind: 'on'; readonly label: string; readonly route: Route }
    | { readonly kind: 'text'; readonly text: string };

const machinefileFact = (file: Served<string>, library: readonly LibraryEntry[], id: string) => {
    const served = servedOf(file);
    return served === undefined || served === ''
        ? []
        : [
              {
                  kind: 'link',
                  label: followedName(served, library),
                  route: { machine: id, page: 'machine', tab: 'machinefile' },
              } as const,
          ];
};

const SYSTEMS = { linux: 'Linux', macos: 'macOS' } as const;

// value: the system a machine runs, said once: not again when its Machinefile's title says it.
function systemFact(seat: Seat, library: readonly LibraryEntry[]): readonly Fact[] {
    const system = seat.kind === 'machine' ? servedOf(seat.machine.system) : undefined;
    if (seat.kind !== 'machine' || system === undefined) {
        return [];
    }
    const file = servedOf(seat.machine.machinefile);
    const title = file === undefined ? '' : followedName(file, library);
    return title.toLowerCase().includes(system) ? [] : [{ kind: 'text', text: SYSTEMS[system] }];
}

function whereOf(seat: Seat): readonly Fact[] {
    if (seat.kind === 'machine') {
        return [
            {
                kind: 'on',
                label: seat.device.name,
                route: { machine: seat.device.id, page: 'machine', tab: 'overview' },
            },
        ];
    }
    const [model, cpus, memory] = [
        servedOf(seat.device.model),
        servedOf(seat.device.cpus),
        servedOf(seat.device.memory),
    ];
    const parts = [
        model,
        cpus === undefined ? undefined : `${String(cpus)} cores`,
        memory === undefined ? undefined : gb(memory),
    ].filter((one): one is string => one !== undefined);
    return parts.length === 0 ? [] : [{ kind: 'text', text: parts.join(' · ') }];
}

// invariant: the facts line holds its Machinefile, where it runs, how long it has been up while it runs, and who uses
// it when that is not the owner; a fact the source does not serve is left out whole, never guessed.
export function factsOf(
    seat: Seat,
    state: StateWord,
    library: readonly LibraryEntry[],
): readonly Fact[] {
    const place = seat.kind === 'device' ? seat.device : seat.machine;
    const up = servedOf(place.up);
    const user = servedOf(place.user);
    const live = state.key !== 'stopped' && state.key !== 'away';
    return [
        ...machinefileFact(place.machinefile, library, idOf(seat)),
        ...systemFact(seat, library),
        ...whereOf(seat),
        ...(up !== undefined && live
            ? [{ kind: 'text', text: `up ${up.replace(' ', NB)}` } as const]
            : []),
        ...(seat.kind === 'machine' && user !== undefined && user !== 'you'
            ? [{ kind: 'text', text: `used by ${user}` } as const]
            : []),
    ];
}

// value: the one verb a state sets first on the header: spawn on a device that answers, try again the Mac that is away, start a stopped machine,
// value: restart one that does not answer, or apply the programs that differ.
// value: an apply with every change kept is drawn closed (`none`), as the demo's.
export type Primary =
    | {
          readonly call: Call;
          readonly icon?: IconName;
          readonly kind: 'act';
          readonly label: string;
          readonly none?: true;
      }
    | { readonly icon: IconName; readonly kind: 'spawn'; readonly label: string };

// value: one more try to reach a Mac: by the name it was linked under when it was linked from here.
const reachCall = (device: Device): Call =>
    device.linked === undefined
        ? { inputs: { device: device.id }, name: 'devices.reach' }
        : { inputs: { device: device.name }, name: 'devices.reach', windowDevice: device.id };

export function primaryOf(
    seat: Seat,
    state: StateWord,
    differ: Differ,
    operation: Operation | undefined,
): Primary | undefined {
    if (state.key === 'away') {
        return { call: reachCall(seat.device), icon: 'redo', kind: 'act', label: 'Try again' };
    }
    if (seat.kind === 'device') {
        return spawnsOn(seat.device)
            ? { icon: 'plus', kind: 'spawn', label: 'Spawn here' }
            : undefined;
    }
    const name = seat.machine.id;
    if (state.key === 'stopped' || (operation !== undefined && seat.machine.power === 'stopped')) {
        return {
            call: { inputs: { name }, name: 'machines.start' },
            icon: 'play',
            kind: 'act',
            label: 'Start',
        };
    }
    if (state.key === 'silent') {
        return {
            call: { inputs: { name }, name: 'machines.restart' },
            icon: 'redo',
            kind: 'act',
            label: 'Restart',
        };
    }
    if (differ.count > 0) {
        return {
            call: applyCallOf(name, differ),
            kind: 'act',
            label: `Apply ${plural(differ.applied.length, 'change')}…`,
            ...(differ.applied.length === 0 ? { none: true } : {}),
        };
    }
    return undefined;
}

// value: the checks that fail on a place, the count its Machinefile tab carries.
export function failingOf(
    health: Served<readonly MachineChecks[]> | undefined,
    id: string,
): number {
    if (health === undefined || isUnserved(health)) {
        return 0;
    }
    return (health.find((one) => one.machine === id)?.checks ?? []).filter(
        (one) => one.state === 'fail',
    ).length;
}

// value: an extension resolved on a place: its value and where it comes from, none when it is not set there or its
// value: levels are not served.
export function resolvedOn(extension: Extension | undefined, seat: Seat): Resolved | undefined {
    const levels = servedOf(extension?.levels);
    if (extension === undefined || levels === undefined) {
        return undefined;
    }
    return resolveLevel(
        levels,
        { device: seat.device.id, id: idOf(seat), isDevice: seat.kind === 'device' },
        servedOf(extension.deviceOnly) ?? false,
    );
}
