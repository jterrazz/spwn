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
import { deviceState, machineState } from '../../../../../application/fleet/rules.ts';
import type { StateWord } from '../../../../../application/fleet/rules.ts';
import { gb, NB, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { IconName } from '../../parts/icons.tsx';
import type { TabModule } from '../../shell/modules.ts';
import { applyCallOf } from '../../tabs/machinefile/picked.ts';
import type { Differ } from '../../tabs/machinefile/picked.ts';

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

// invariant: the header says an unreachable place as "Unreachable" alone, its last sighting kept for the tooltip of
// the tree; a machine on such a device adds the sentence under its facts.
export function stateOf(seat: Seat, operation: Operation | undefined): StateWord {
    const state =
        seat.kind === 'device'
            ? deviceState(seat.device)
            : machineState(seat.machine, seat.device, operation);
    return state.key === 'away' ? { ...state, label: 'Unreachable' } : state;
}

// value: whether the place answers and runs: a device that answers, or a running machine on one.
export function isRunning(seat: Seat): boolean {
    if (seat.device.reach !== 'ok') {
        return false;
    }
    return seat.kind === 'device' || seat.machine.power === 'running';
}

export type Fact =
    | { readonly kind: 'link'; readonly label: string; readonly route: Route }
    | { readonly kind: 'on'; readonly label: string; readonly route: Route }
    | { readonly kind: 'text'; readonly text: string };

const machinefileFact = (file: Served<string>, library: readonly LibraryEntry[], id: string) => {
    const served = servedOf(file);
    const name = library.find((one) => one.id === served)?.name;
    return name === undefined
        ? []
        : [
              {
                  kind: 'link',
                  label: name,
                  route: { machine: id, page: 'machine', tab: 'machinefile' },
              } as const,
          ];
};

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
        ...whereOf(seat),
        ...(up !== undefined && live
            ? [{ kind: 'text', text: `up ${up.replace(' ', NB)}` } as const]
            : []),
        ...(seat.kind === 'machine' && user !== undefined && user !== 'you'
            ? [{ kind: 'text', text: `used by ${user}` } as const]
            : []),
    ];
}

// value: the one verb a state sets first on the header: spawn on a device that answers, start a stopped machine,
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

export function primaryOf(
    seat: Seat,
    state: StateWord,
    differ: Differ,
    operation: Operation | undefined,
): Primary | undefined {
    if (seat.kind === 'device') {
        return seat.device.reach === 'ok'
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
    if (differ.count > 0 && state.key !== 'away') {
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

export type TabItem = {
    readonly count?: number;
    readonly extension: boolean;
    readonly icon?: IconName;
    readonly id: string;
    readonly label: string;
    readonly unset: boolean;
};

// value: the names of Spwn's own tabs, in their order after Overview.
const CORE: readonly (readonly [id: string, label: string])[] = [
    ['machinefile', 'Machinefile'],
    ['machines', 'Machines'],
];

// value: the icons an extension may name on its tab; one the parts do not draw shows no icon.
const EXTENSION_ICONS: readonly IconName[] = [
    'cube',
    'disk',
    'key',
    'lock',
    'moon',
    'net',
    'pulse',
    'save',
    'server',
];

const iconOf = (name: string | undefined): IconName | undefined =>
    EXTENSION_ICONS.find((one) => one === name);

const rankOf = (order: readonly string[], id: string): number => {
    const at = order.indexOf(id);
    return at === -1 ? order.length : at;
};

// invariant: the tabs come from the registry and the fleet: Overview, then Spwn's own tabs that apply, then one per
// invariant: extension the fleet serves that applies, those set here first and those unset last, each group in the
// invariant: fleet's order of its extensions. A tab no served extension backs is never listed, so none is drawn blank;
// invariant: a served extension with a page and no tab of its own is listed, its tab drawn by the generic one.
export function tabItemsOf(
    modules: readonly TabModule[],
    seat: Seat,
    extensions: readonly Extension[],
    failing: number,
): readonly TabItem[] {
    const tabbed = { device: seat.kind === 'device', id: idOf(seat) };
    const applying = modules.filter((one) => one.applies(tabbed));
    const coreOrder = CORE.map(([id]) => id);
    const core = applying
        .filter((one) => one.kind === 'core' && one.id !== 'overview')
        .toSorted(
            (a, b) => rankOf(coreOrder, a.id) - rankOf(coreOrder, b.id) || a.id.localeCompare(b.id),
        )
        .map((one): TabItem => {
            const label = CORE.find(([id]) => id === one.id)?.[1] ?? capital(one.id);
            const count = one.id === 'machinefile' && failing > 0 ? { count: failing } : {};
            return { ...count, extension: false, id: one.id, label, unset: false };
        });
    const order = extensions.map((one) => one.id);
    const served = new Set(extensions.map((one) => one.id));
    const own = new Set(modules.map((one) => one.id));
    const generic = extensions
        .filter((one) => one.tab && !own.has(one.id))
        .map((one) => ({ id: one.id }));
    const added = [
        ...applying.filter((one) => one.kind === 'extension' && served.has(one.id)),
        ...generic,
    ]
        .map((one): TabItem => {
            const extension = extensions.find((each) => each.id === one.id);
            const icon = iconOf(extension?.icon);
            return {
                extension: true,
                ...(icon === undefined ? {} : { icon }),
                id: one.id,
                label: extension?.name ?? capital(one.id),
                unset: resolvedOn(extension, seat) === undefined,
            };
        })
        .toSorted(
            (a, b) =>
                Number(a.unset) - Number(b.unset) || rankOf(order, a.id) - rankOf(order, b.id),
        );
    return [
        { extension: false, id: 'overview', label: 'Overview', unset: false },
        ...core,
        ...added,
    ];
}
