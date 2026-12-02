import { packageData } from '../../case/own.ts';
import type { Service } from '../../service.ts';
import { composeMachine } from './compose.ts';
import type { Machine } from './compose.ts';
import type { Extension, Program, Seed, SystemDefinition } from './define.ts';
import { macosSystem, ubuntuSystem } from './definitions.ts';
import { settled } from './settle.ts';

// value: what a machine of a specification is composed with beside its system: the extensions whose doubles it has,
// the stand-ins a proof declared, and the seeds it lays.
export interface Composition {
    readonly declared?: readonly Program[];
    readonly doubles?: readonly Extension[];
    readonly seeds?: readonly Seed[];
}

// invariant: a system's service composes a fresh machine for every chain, from the system, the package's own data and
// what the specification declared, so no chain sees a file, a state or a run of another; the chain's end settles it:
// a refusal the chain never read, or a bin it left open, fails the chain even when the subject caught the refusal.
function serviceOf(definition: SystemDefinition): {
    readonly compose: (composition?: Composition) => Service<Machine>;
} {
    return {
        compose: (composition = {}) => ({
            end: () => undefined,
            start: () => ({
                handle: composeMachine(definition, {
                    data: packageData(),
                    extensions: composition.doubles ?? [],
                    programs: composition.declared ?? [],
                    seeds: composition.seeds ?? [],
                }),
                reset: settled,
            }),
            tier: 'emulated',
        }),
    };
}

export const macos = serviceOf(macosSystem);
export const ubuntu = serviceOf(ubuntuSystem);
