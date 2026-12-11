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
    "Spwn's engine refused to open: the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9. To repair it: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory.";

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

// value: a stop, a listener or a wait that does nothing.
const nothing = (): undefined => undefined;

// value: a shell's read of a refusal the process does not know.
async function unread(): Promise<undefined> {
    await Promise.resolve();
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
                app: 'Spwn',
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

    test('a refused start names the app by the name its process gives (SPACES-3 read, finding 1)', async () => {
        // Given - an engine nobody answers, and the shell of the app its process names Spwn Next, which read a refusal
        const work = working(thrown);
        const lines: EngineLine[] = [];
        const shell = {
            app: 'Spwn Next',
            refused: async () => await Promise.resolve({ said: 'the home is not absolute' }),
        };

        // When - the line of the engine is followed, and the shell has read the refusal
        refusedIn(nobody().engine, shell, work).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // Then - the engine is said that app's
        expect(lines.at(-1)).toStrictEqual({
            at: '/s/engine.sock',
            state: 'absent',
            unplaced: "Spwn Next's engine refused to open: the home is not absolute.",
        });
    });

    test('a refusal read once is said at once with each line after it, never flickering back to reopen (amendment 178)', async () => {
        // Given - an engine nobody answers, and a shell that read the memory's refusal
        const work = working(thrown);
        const lines: EngineLine[] = [];
        const down = nobody();
        const shell = {
            app: 'Spwn',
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

    test('a refusal the process reads only after the first line is said while nobody answers still, read again each wait (PREVIEW-FIX)', async () => {
        // Given - an engine nobody answers, said once, and a shell that reads nothing, then words, then the refusal
        const work = working(thrown);
        const lines: EngineLine[] = [];
        const reads: readonly (Refusal | undefined)[] = [
            undefined,
            { said: OTHER_SHAPED.said },
            OTHER_SHAPED,
        ];
        let read = 0;
        const waits: { readonly ms: number; readonly run: () => void }[] = [];
        const shell = {
            app: 'Spwn',
            fresh: freshened,
            refused: async () => {
                read += 1;
                await Promise.resolve();
                return reads[Math.min(read, reads.length) - 1];
            },
        };
        const later = (ms: number, run: () => void): (() => void) => {
            waits.push({ ms, run });
            return nothing;
        };
        refusedIn(nobody().engine, shell, work, later).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // When - each wait passes, the line of the engine unchanged
        waits.shift()?.run();
        await work.settled();
        waits.shift()?.run();
        await work.settled();

        // Then - the words once read, then the fresh memory once the process read its code, each wait of 2 s
        const words = { at: '/s/engine.sock', state: 'absent', unplaced: OTHER_SHAPE_SAID };
        expect(lines).toStrictEqual([
            { at: '/s/engine.sock', state: 'absent' },
            words,
            { ...words, fresh: true },
        ]);
        expect(waits.map((wait) => wait.ms)).toStrictEqual([2000]);
    });

    test('the refusal is read again no more once the engine answers, nor once the line is no longer followed (PREVIEW-FIX)', async () => {
        // Given - an engine nobody answers, then one that runs, and a shell that reads no refusal
        const work = working(thrown);
        const heard = new Set<(line: EngineLine) => void>();
        const engine: Engine = {
            ...nobody().engine,
            follow: (listener) => {
                heard.add(listener);
                listener({ at: '/s/engine.sock', state: 'absent' });
                return () => {
                    heard.delete(listener);
                };
            },
        };
        let reads = 0;
        const waits: (() => void)[] = [];
        let cancelled = 0;
        const later = (_ms: number, then: () => void): (() => void) => {
            waits.push(then);
            return () => {
                cancelled += 1;
            };
        };
        const shell = {
            app: 'Spwn',
            refused: async (): Promise<undefined> => {
                reads += 1;
                await Promise.resolve();
            },
        };
        const stop = refusedIn(engine, shell, work, later).follow(nothing);
        await work.settled();

        // When - the engine answers, a wait left over passes, then the line is no longer followed
        for (const one of heard) {
            one({ state: 'running' });
        }
        waits.shift()?.();
        await work.settled();
        stop();

        // Then - one read only, and each wait begun cancelled
        expect(reads).toBe(1);
        expect(cancelled).toBeGreaterThanOrEqual(1);
    });

    test('the end of the follow stops the wait begun while nobody answers (PREVIEW-FIX)', async () => {
        // Given - an engine nobody answers, a shell that reads no refusal, and a wait that counts its stops
        const work = working(thrown);
        let cancelled = 0;
        const later = (): (() => void) => () => {
            cancelled += 1;
        };
        const stop = refusedIn(
            nobody().engine,
            { app: 'Spwn', refused: unread },
            work,
            later,
        ).follow(nothing);
        await work.settled();

        // When - the line is no longer followed
        stop();

        // Then - the wait begun is stopped
        expect(cancelled).toBe(1);
    });
});
