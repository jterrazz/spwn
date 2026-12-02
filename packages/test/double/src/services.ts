import { packageData } from '../../case/own.ts';
import type { Service } from '../../service.ts';
import { composeMachine } from './compose.ts';
import type { Machine } from './compose.ts';
import type { Extension, Program, Seed, SystemDefinition } from './define.ts';
import { macosSystem, ubuntuSystem } from './definitions.ts';
import { bin } from './face.ts';
import { settled } from './settle.ts';

// value: what a machine of a specification is composed with beside its system: the extensions whose doubles it has,
// the stand-ins a proof declared, the ground it lays, and whether it hands a bin of its doubles for the PATH of a
// program the chain runs.
export interface Composition {
    readonly bin?: boolean;
    readonly declared?: readonly Program[];
    readonly doubles?: readonly Extension[];
    readonly ground?: readonly Seed[];
}

// invariant: a system's service composes a fresh machine for every chain, from the system, the package's own data and
// what the specification declared, so no chain sees a file, a state or a run of another; the chain's end settles it:
// a refusal the chain never read, or a bin it left open, fails the chain even when the subject caught the refusal.
// Asked for a bin, it opens one of the system's doubles for the chain, whose folder it hands for the PATH of the
// program the chain runs, and closes it at the chain's end, a run no double answered failing the chain.
function serviceOf(definition: SystemDefinition): {
    readonly compose: (composition?: Composition) => Service<Machine>;
} {
    return {
        compose: (composition = {}) => ({
            end: () => undefined,
            start: async () => {
                const data = packageData();
                const handle = composeMachine(definition, {
                    data,
                    extensions: composition.doubles ?? [],
                    programs: composition.declared ?? [],
                    seeds: composition.ground ?? [],
                });
                if (composition.bin !== true) {
                    return { handle, reset: settled };
                }
                const opened = await bin(definition, { data });
                return {
                    handle,
                    path: [opened.path],
                    reset: () => {
                        opened.close();
                        settled();
                    },
                };
            },
            tier: 'emulated',
        }),
    };
}

export const macos = serviceOf(macosSystem);
export const ubuntu = serviceOf(ubuntuSystem);
