import { ENGINE_ACTS } from '../../../application/fleet/commands.ts';
import type { Fleet } from '../../../application/fleet/gateway.ts';
import type { Image, Permission } from '../../../application/fleet/model.ts';
import type { Follow } from '../../../application/fleet/read.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import { freeMemory } from '../../../application/fleet/rules.ts';
import type { Timer } from '../engine/watched.ts';
import { operationsOf, ran } from './acts.ts';
import { seriesOf } from './series.ts';
import { fresh, FIXED_NOW, instantsAt, needsOf } from './state.ts';
import type { Mutable } from './state.ts';
import type { Variant } from './world.ts';
import { devicesOf, extensionsOf, healthOf, journalOf, libraryOf, machinefileOf, rulesOf } from './world.ts';

// value: how a fixture is made: the clock its acts run on, how it answers, and whether it refuses every act.
export type Options = { readonly refusing?: boolean; readonly timer: Timer; readonly variant?: Variant };

// value: the images of the demo's System images page (p-library.js), the macOS one older until it is updated.
function imagesOf(updated: boolean): readonly Image[] {
    return [
        { name: 'ubuntu-24.04', size: 4, state: 'here', system: 'Linux', usedBy: ['development-linux', 'tmp-bench4'] },
        { name: 'macos-tahoe-base', size: 54, state: updated ? 'here' : 'older', system: 'macOS', usedBy: ['development-macos', 'tmp-desktop1-build'] },
        { name: 'macos-sequoia-base', size: 38, state: 'here', system: 'macOS', usedBy: [] },
    ];
}

// value: the macOS permissions of the demo's Settings page (p-settings.js).
const PERMISSIONS: readonly Permission[] = [
    { name: 'Local network', reason: 'Needed to reach the machines of this device.', required: true, state: 'granted' },
    { name: 'Notifications', reason: 'For the two notices above.', required: false, state: 'granted' },
    { name: 'Full disk access', reason: 'Not needed: Spwn never reads your own files.', required: false, state: 'not-needed' },
];

// invariant: the fixture is the demo's world in memory, on a fixed hour: every read answers at once and again at each
// change an act makes, and its acts replay the demo's steps and durations on the clock it is handed. It holds no
// engine and is never composed into a release.
export function fixtureFleet(options: Options): Fleet {
    const variant = options.variant ?? 'drawn';
    const at = instantsAt(FIXED_NOW);
    const state: Mutable = fresh(variant === 'calm', at);
    const now = (): number => options.timer.now?.().getTime() ?? FIXED_NOW;
    const listeners = new Set<() => void>();
    const changed = (): void => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    function follow<T>(read: () => T): Follow<T> {
        return (heard) => {
            const tell = (): void => {
                heard({ at: now(), kept: false, kind: 'read', value: read() });
            };
            listeners.add(tell);
            tell();
            return () => {
                listeners.delete(tell);
            };
        };
    }
    const cached = new Map<string, ReturnType<typeof seriesOf>>();
    const devices = (): ReturnType<typeof devicesOf> => devicesOf(state, variant, at);
    return {
        built: (call) => (variant === 'unserved' ? ENGINE_ACTS.has(call) : true),
        devices: follow(devices),
        engine: follow(() => ({ state: 'running' as const, version: '1.0.0-beta.5' })),
        extensions: follow(() => extensionsOf(state, variant)),
        health: follow(() => healthOf(state, variant, at)),
        images: follow(() => imagesOf(state.image).map((one) => (variant === 'unserved' ? { ...one, size: UNSERVED, usedBy: UNSERVED } : one))),
        journal: follow(() => journalOf(variant, at)),
        library: follow(() => libraryOf(variant)),
        machinefile: (machine) => follow(() => machinefileOf(state, variant, at, machine)),
        needs: follow(() => needsOf(state, at)),
        operations: follow(() => operationsOf(state)),
        permissions: follow(() => PERMISSIONS),
        rules: follow(() => rulesOf(state, variant, at)),
        run: async (call, answer) =>
            options.refusing === true
                ? { kind: 'refused', said: 'The demo refuses every act.' }
                : await ran({ answer, at, call, changed, now, state, timer: options.timer }),
        source: 'fixture',
        usage: (machine, metric) =>
            follow(() => {
                if (variant === 'unserved') {
                    return UNSERVED;
                }
                const key = `${machine}:${metric}`;
                const known = cached.get(key);
                if (known !== undefined) {
                    return known;
                }
                const raw = state.machines[machine];
                const host = devices().find((one) => one.id === machine);
                const free = host === undefined ? undefined : freeMemory(host, state.operations);
                const base = metric === 'cpu' ? raw?.cpu || 10 : host === undefined ? (raw?.mem ?? 0) * 0.5 : ((raw?.mem ?? 0) - (free ?? 0)) * 0.9;
                const series = seriesOf(machine, metric, base, metric === 'cpu' ? 100 : (raw?.mem ?? 0));
                cached.set(key, series);
                return series;
            }),
    };
}
