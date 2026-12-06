import { describe, expect, test } from 'vitest';

import type { Engine, EngineLine } from '../../application/gateway/engine.ts';
import type { Freshened, Refusal } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { refusedIn } from '../refused.ts';

// value: the refusal of a memory of another shape, as the shell reads it: the engine's two lines, which a fresh memory
// repairs as the process read it by the refusal's code.
const OTHER_SHAPED: Refusal = {
    fresh: true,
    said: "the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9\n  repair: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory",
};

// value: the sentence the window says of that refusal.
const OTHER_SHAPE_SAID =
    "Spwn Next's engine refused to open: the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9. To repair it: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory.";

// value: an engine nobody answers, which says so once it is followed and again at each `again` of the proof.
function nobody(): { readonly again: () => void; readonly engine: Engine } {
    const heard = new Set<(line: EngineLine) => void>();
    return {
        again: () => {
            for (const one of heard) {
                one({ at: '/s/engine.sock', state: 'absent' });
            }
        },
        engine: {
            act: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            follow: (listener) => {
                heard.add(listener);
                listener({ at: '/s/engine.sock', state: 'absent' });
                return () => {
                    heard.delete(listener);
                };
            },
            list: () => () => undefined,
            navigate: () => () => undefined,
            plan: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            read: () => () => undefined,
        },
    };
}

// value: a fresh memory as a shell answers the yes.
async function freshened(): Promise<Freshened> {
    return await Promise.resolve({
        aside: 'memory.db.shape-7.20251206T101500Z.bak',
        state: 'aside',
    });
}

function thrown(error: unknown): never {
    throw error;
}

describe('refused', () => {
    test.each([
        ['the memory of another shape, where the shell sets it aside', OTHER_SHAPED, true, true],
        ['the memory of another shape, where no shell sets it aside', OTHER_SHAPED, false, false],
        [
            'the words of the memory, which the process did not say fresh',
            { said: OTHER_SHAPED.said },
            true,
            false,
        ],
    ] as const)(
        'a refused start is said in its words, offering a fresh memory only where the process says it repairs it: %s (amendment 178)',
        async (_case, refusal, sets, offered) => {
            // Given - an engine nobody answers, and a shell that read that refusal, and sets the memory aside or not
            const work = working(thrown);
            const lines: EngineLine[] = [];
            const shell = {
                refused: async () => await Promise.resolve(refusal),
                ...(sets ? { fresh: freshened } : {}),
            };

            // When - the line of the engine is followed, and the shell has read the refusal
            refusedIn(nobody().engine, shell, work).follow((line) => {
                lines.push(line);
            });
            await work.settled();

            // Then - the refusal in its words, and a fresh memory offered only where the process said so, with a shell
            expect(lines.at(-1)).toStrictEqual({
                at: '/s/engine.sock',
                ...(offered ? { fresh: true } : {}),
                state: 'absent',
                unplaced: OTHER_SHAPE_SAID,
            });
        },
    );

    test('a refusal read once is said at once with each line after it, never flickering back to reopen (amendment 178)', async () => {
        // Given - an engine nobody answers, and a shell that read the memory's refusal
        const work = working(thrown);
        const lines: EngineLine[] = [];
        const down = nobody();
        const shell = {
            fresh: freshened,
            refused: async () => await Promise.resolve(OTHER_SHAPED),
        };
        refusedIn(down.engine, shell, work).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // When - nobody answers again
        down.again();
        await work.settled();

        // Then - the first line bare, then each with the refusal at once, and no line said again for the same refusal
        const said = {
            at: '/s/engine.sock',
            fresh: true,
            state: 'absent',
            unplaced: OTHER_SHAPE_SAID,
        };
        expect(lines).toStrictEqual([{ at: '/s/engine.sock', state: 'absent' }, said, said]);
    });
});
