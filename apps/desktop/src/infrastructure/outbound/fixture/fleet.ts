import { ENGINE_ACTS, PLANNED } from '../../../application/fleet/commands.ts';
import type { Fleet } from '../../../application/fleet/gateway.ts';
import type {
    Device,
    Hypervisor,
    Image,
    Leftover,
    Metric,
    Permission,
    Series,
    ThisDevice,
} from '../../../application/fleet/model.ts';
import type { Follow } from '../../../application/fleet/read.ts';
import { servedOf, UNSERVED } from '../../../application/fleet/read.ts';
import { freeMemory } from '../../../application/fleet/rules.ts';
import { OLDER } from '../engine/fleet/asked.ts';
import type { Timer } from '../engine/watched.ts';
import { operationsOf, ran } from './acts.ts';
import {
    accountsOf,
    awakeOf,
    networkOf,
    passwordsOf,
    serversOf,
    storageOf,
    VOLUME,
} from './exposed.ts';
import { needsOf } from './needs.ts';
import { realFleet } from './real.ts';
import { seriesOf } from './series.ts';
import { standingOf } from './standing.ts';
import { FIXED_NOW, fresh, instantsAt } from './state.ts';
import type { Mutable } from './state.ts';
import { usualOf } from './usual.ts';
import type { Variant } from './world.ts';
import {
    devicesOf,
    extensionsOf,
    foldersOf,
    healthOf,
    journalOf,
    libraryOf,
    machinefileOf,
    rulesOf,
} from './world.ts';

// value: how a fixture is made: the clock its acts run on, how it answers, and whether it refuses every act.
export type Options = {
    readonly refusing?: boolean;
    readonly timer: Timer;
    readonly variant?: Variant;
};

// value: the images of the demo's System images page (p-library.js), the macOS one older until it is updated, and
// value: the unused one gone once freed.
function imagesOf(updated: boolean, freed: boolean): readonly Image[] {
    const images: readonly Image[] = [
        {
            name: 'ubuntu-24.04',
            size: 4,
            state: 'here',
            system: 'Linux',
            usedBy: ['domekitchen-linux', 'tmp-bench9'],
            volume: VOLUME,
        },
        {
            name: 'macos-tahoe-base',
            size: 54,
            state: updated ? 'here' : 'older',
            system: 'macOS',
            usedBy: ['domekitchen-macos', 'tmp-desktop7-build'],
            volume: VOLUME,
        },
        {
            name: 'macos-sequoia-base',
            size: 38,
            state: 'here',
            system: 'macOS',
            usedBy: [],
            volume: VOLUME,
        },
    ];
    return freed ? images.filter((one) => one.name !== 'macos-sequoia-base') : images;
}

// value: the disk tmp-bench8 left on the Mac mini, gone once freed.
function leftoversOf(freed: boolean): readonly Leftover[] {
    return freed ? [] : [{ device: 'mac-mini', machine: 'tmp-bench8', size: 3 }];
}

// value: the hypervisor and this device's key: the demo draws neither, so these are the shapes of hypervisor.show and
// value: devices.show filled with the values a trusted copy and a paired Mac answer.
const HYPERVISOR: Hypervisor = { name: 'Tart', trust: 'trusted', version: '2.42.0' };
const THIS_DEVICE: ThisDevice = {
    channels: ['devices', 'library', 'machines', 'needs', 'operations'],
    fingerprint: 'SHA256:q3J4bNEo6gNTQ5zCe6v0C2mZ5N1fGx8YtE7k9rWb1aU',
};

// value: the macOS permissions of the demo's Settings page (p-settings.js).
const PERMISSIONS: readonly Permission[] = [
    {
        name: 'Local network',
        reason: 'Needed to reach the machines of this device.',
        required: true,
        state: 'granted',
    },
    {
        name: 'Notifications',
        reason: 'For alerts from Spwn.',
        required: false,
        state: 'granted',
    },
    {
        name: 'Full disk access',
        reason: 'Not needed.',
        required: false,
        state: 'not-needed',
    },
];

type Bus = { readonly changed: () => void; readonly follow: <T>(read: () => T) => Follow<T> };

// value: the fixture's listeners: each follow is told at once, then again at every change.
function busOf(now: () => number): Bus {
    const listeners = new Set<() => void>();
    return {
        changed: () => {
            for (const listener of listeners) {
                listener();
            }
        },
        follow: (read) => (heard) => {
            const tell = (): void => {
                heard({ at: now(), kept: false, kind: 'read', value: read() });
            };
            listeners.add(tell);
            tell();
            return () => {
                listeners.delete(tell);
            };
        },
    };
}

// value: the level a series is drawn around, as the demo reads it (data.js `series`): a machine's cpu, or the memory
// value: its device holds, or half a machine's own.
function baseOf(
    state: Mutable,
    devices: readonly Device[],
    machine: string,
    metric: Metric,
): number {
    const raw = state.machines[machine];
    if (metric === 'cpu') {
        return raw === undefined || raw.cpu === 0 ? 10 : raw.cpu;
    }
    const host = devices.find((one) => one.id === machine);
    if (host === undefined) {
        return (raw?.mem ?? 0) * 0.5;
    }
    const kept = raw?.sysmem ?? UNSERVED;
    return ((raw?.mem ?? 0) - (freeMemory({ ...host, kept }, state.operations) ?? 0)) * 0.9;
}

type Held = {
    readonly cached: Map<string, Series>;
    readonly devices: readonly Device[];
    readonly state: Mutable;
};

function usageOf(
    { cached, devices, state }: Held,
    machine: string,
    metric: Metric,
    at: number,
): Series {
    const key = `${machine}:${metric}`;
    const known = cached.get(key);
    if (known !== undefined) {
        return known;
    }
    const series = seriesOf(machine, metric, {
        base: baseOf(state, devices, machine, metric),
        max: metric === 'cpu' ? 100 : (state.machines[machine]?.mem ?? 0),
        at,
    });
    cached.set(key, series);
    return series;
}

// value: a CPU reading with the disk read beside it, as the engine's own activity gives both.
function besideDisk(state: Mutable, machine: string, series: Series): Series {
    const held = servedOf(storageOf(state, machine));
    return held === undefined
        ? series
        : { ...series, disk: { free: held.free, total: held.total } };
}

export function fixtureFleet(options: Options): Fleet {
    return options.variant === 'real'
        ? realFleet(options.timer, { macs: { held: 'none', linked: 'none' } })
        : demoFleet(options);
}

// invariant: the demo offers no act its world cannot carry out, and the engine's source none in a form it does not take.
const openOf =
    (variant: Variant): Fleet['built'] =>
    (call, asked) =>
        variant === 'unserved'
            ? ENGINE_ACTS.has(call) &&
              (call !== 'storage.free' || asked?.inputs.leftovers === undefined)
            : call === 'servers.enable' ||
              call === 'storage.free' ||
              call.startsWith('devices.') ||
              call.startsWith('extensions.') ||
              (call !== 'machines.rebuild' && !call.startsWith('settings.') && !PLANNED.has(call));

// value: a read of an engine that does not know its call.
const older = (heard: (read: typeof OLDER) => void): (() => void) => {
    heard(OLDER);
    return () => undefined;
};

// value: the images as the source lists them: one that serves little sizes none and says no use.
const listedOf = (state: Mutable, variant: Variant): readonly Image[] =>
    imagesOf(state.image, state.freed).map((one) =>
        variant === 'unserved' ? { ...one, size: UNSERVED, usedBy: UNSERVED } : one,
    );

function demoFleet(options: Options): Fleet {
    const variant = options.variant ?? 'drawn';
    const now = (): number => options.timer.now?.().getTime() ?? FIXED_NOW;
    const at = instantsAt(now());
    const state: Mutable = fresh(variant === 'calm');
    const { changed, follow } = busOf(now);
    const world = { at, changed, now, state, timer: options.timer };
    const cached = new Map<string, Series>();
    const known = <T>(read: () => T): Follow<T> => (variant === 'unserved' ? older : follow(read));
    const exposed =
        <T>(read: (place: string) => T | typeof UNSERVED) =>
        (place: string): Follow<T | typeof UNSERVED> =>
            follow(() => (variant === 'unserved' ? UNSERVED : read(place)));
    return {
        accounts: exposed((place) => accountsOf(state, place)),
        aimed: async (name) => await Promise.resolve({ host: `${name}.local` }),
        automations: () => follow(() => UNSERVED),
        awake: exposed((place) => awakeOf(state, place)),
        built: openOf(variant),
        device: follow(() => THIS_DEVICE),
        devices: follow(() => devicesOf(state, variant, at)),
        engine: follow(() => ({ state: 'running' as const, version: '1.0.0-beta.5' })),
        extensions: follow(() => extensionsOf(variant)),
        folders: follow(() => foldersOf()),
        health: known(() => healthOf(state, variant, at)),
        hypervisor: follow(() => HYPERVISOR),
        images: follow(() => listedOf(state, variant)),
        journal: follow(() => journalOf(variant, at)),
        leftovers: follow(() => (variant === 'unserved' ? UNSERVED : leftoversOf(state.freed))),
        library: follow(() => libraryOf(variant)),
        machinefile: (machine) => follow(() => machinefileOf(state, variant, at, machine)),
        needs: follow(() => needsOf(state, at)),
        network: exposed((place) => networkOf(state, place)),
        operations: follow(() => operationsOf(state)),
        passwords: exposed((place) => passwordsOf(state, place)),
        permissions: follow(() => PERMISSIONS),
        rules: known(() => rulesOf(state, variant, at)),
        run: async (call, answer, _attempt, progress) =>
            options.refusing === true
                ? { kind: 'refused', said: 'The demo refuses every act.' }
                : await ran({ ...world, answer, call, progress }),
        servers: exposed((place) => serversOf(state, place, now())),
        source: 'fixture',
        standing: (id, place) =>
            follow(() => (variant === 'unserved' ? UNSERVED : standingOf(state, id, place))),
        storage: exposed((place) => storageOf(state, place)),
        usage: (machine, metric) =>
            known(() => {
                const devices = devicesOf(state, variant, at);
                const series = usageOf({ cached, devices, state }, machine, metric, at.now);
                return metric === 'cpu' ? besideDisk(state, machine, series) : series;
            }),
        usual: (call, part = 'whole') =>
            variant === 'unserved' || part !== 'whole' ? UNSERVED : (usualOf(call) ?? UNSERVED),
    };
}
