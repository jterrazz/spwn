import type { Freshened, Refusal, Shell } from '../../../src/application/gateway/shell.ts';

/** The engine's refusal of a memory of another shape, as the process hands it: its two lines, and a fresh memory. */
export const MEMORY_REFUSED: Refusal = {
    fresh: true,
    said: "the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 1481566552, and this build reads 3790232164\n  repair: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory",
};

/** Another refusal of the engine's start: a folder of its state that is not its own. */
export const FOREIGN_REFUSED: Refusal = {
    said: "a folder the engine works in is not spwn-next's own: /Users/you/.local/state/spwn-next: /Users/you/.local/state is not a folder\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there",
};

/** The name the memory takes beside itself once set aside, as the process answers it. */
export const ASIDE = 'memory.db.shape-1481566552.20261206T101500Z.bak';

// value: the refusal each `?refused=` names.
const REFUSALS: Readonly<Record<string, Refusal>> = {
    foreign: FOREIGN_REFUSED,
    memory: MEMORY_REFUSED,
};

/**
 * A shell whose engine refused its start as `?refused=` names, `memory` or `foreign`, and that sets the memory aside
 * on the owner's yes, answering the name it took, as the process does.
 */
export function refusing(shell: Shell, named: string): Shell {
    const refusal = REFUSALS[named];
    return {
        ...shell,
        fresh: async (): Promise<Freshened> =>
            await Promise.resolve({ aside: ASIDE, state: 'aside' }),
        refused: async () => await Promise.resolve(refusal),
    };
}
