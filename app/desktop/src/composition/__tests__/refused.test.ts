import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../application/fleet/gateway.ts';
import type { Read } from '../../application/fleet/read.ts';
import type { EngineLine } from '../../application/gateway/engine.ts';
import type { Freshened, Refusal } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { fixtureFleet } from '../../infrastructure/outbound/fixture/fleet.ts';
import { refusalSaid, refusedIn, refusedOn } from '../refused.ts';
import type { Lined } from '../refused.ts';

// value: the refusal of a memory of another shape, as the shell reads it: the engine's two lines, which a fresh memory
// value: repairs as the process read it by the refusal's code.
const OTHER_SHAPED: Refusal = {
    fresh: true,
    said: "the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9\n  repair: open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again",
};

// value: the sentence the window says of that refusal.
const OTHER_SHAPE_SAID =
    "Spwn's engine refused to open: the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9. To repair it: open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again.";

// value: what an engine that refused its start because its memory's file is not private wrote on its stream of errors.
async function notPrivate(): Promise<Refusal> {
    return await Promise.resolve({
        said: 'Spwn needs a private database file at this path: memory.db\n  repair: check the owner and permissions of memory.db and keep a backup before moving anything aside\n',
    });
}

// value: an engine nobody answers, which says so once it is followed and again at each `again` of the proof, and
// value: whatever line the proof has it `say`.
function nobody(): {
    readonly again: () => void;
    readonly engine: Lined;
    readonly say: (line: EngineLine) => void;
} {
    const heard = new Set<(line: EngineLine) => void>();
    const say = (line: EngineLine): void => {
        for (const one of heard) {
            one(line);
        }
    };
    return {
        again: () => {
            say({ at: '/s/engine.sock', state: 'absent' });
        },
        engine: {
            follow: (listener) => {
                heard.add(listener);
                listener({ at: '/s/engine.sock', state: 'absent' });
                return () => {
                    heard.delete(listener);
                };
            },
        },
        say,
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

// value: a fleet whose engine says each of `reads` once it is followed, and nothing after.
function fleetSaying(reads: readonly Read<EngineLine>[]): Fleet {
    return {
        ...fixtureFleet({ timer: { after: () => nothing }, variant: 'drawn' }),
        engine: (heard) => {
            for (const read of reads) {
                heard(read);
            }
            return nothing;
        },
    };
}

describe('refused', () => {
    test('a refused start of the engine is said in the window in its own words, with its repair (R3)', async () => {
        // Given - an engine nobody answers, and a shell whose engine refused its start as an old install refuses
        const work = working(thrown);
        const lines: EngineLine[] = [];
        const absent: Lined = {
            follow: (heard) => {
                heard({ at: '/h/.local/state/spwn-next/engine.sock', state: 'absent' });
                return nothing;
            },
        };

        // When - the line of the engine is followed, and the shell has read the refusal
        refusedIn(absent, { app: 'Spwn', refused: notPrivate }, work).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // Then - nobody answers, then the same line with the engine's sentence and its repair
        expect(lines).toStrictEqual([
            { at: '/h/.local/state/spwn-next/engine.sock', state: 'absent' },
            {
                at: '/h/.local/state/spwn-next/engine.sock',
                state: 'absent',
                unplaced:
                    "Spwn's engine refused to open: Spwn needs a private database file at this path: memory.db. To repair it: check the owner and permissions of memory.db and keep a backup before moving anything aside.",
            },
        ]);
    });

    test.each([
        ['nothing said', '', undefined],
        [
            'a refusal with no repair',
            'the home is not absolute\n',
            "Spwn's engine refused to open: the home is not absolute.",
        ],
    ] as const)(
        'a refusal of the start is said from what the engine wrote: %s (R3)',
        (_case, said, sentence) => {
            // Given - what the engine wrote on its stream of errors
            const written = said;

            // Then - the window's sentence, or none
            expect(refusalSaid(written, 'Spwn')).toBe(sentence);
        },
    );

    test('a line that says nobody answers and already says why keeps that reason, and the shell is not asked (R3)', async () => {
        // Given - a line that carries why the app started no engine, and a shell that counts its reads
        const work = working(thrown);
        let asked = 0;
        const lines: EngineLine[] = [];
        const placed: Lined = {
            follow: (heard) => {
                heard({ at: '/x', state: 'absent', unplaced: 'move it to /Applications' });
                return nothing;
            },
        };

        // When - it is followed
        refusedIn(
            placed,
            {
                app: 'Spwn',
                refused: async () => {
                    asked += 1;
                    return await Promise.resolve({ said: 'other' });
                },
            },
            work,
        ).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // Then - its own reason alone, and no read of the refusal
        expect([lines, asked]).toStrictEqual([
            [{ at: '/x', state: 'absent', unplaced: 'move it to /Applications' }],
            0,
        ]);
    });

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
        'a refused start is said in its words, offering a fresh memory only where the process says it repairs it: %s',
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

    test('a refusal read once is said at once with each line after it, never flickering back to reopen', async () => {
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

    test('a refusal the process reads only after the first line is said while nobody answers still, read again each wait', async () => {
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

    test('the refusal is read again no more once the engine answers, nor once the line is no longer followed', async () => {
        // Given - an engine nobody answers, then one that runs, and a shell that reads no refusal
        const work = working(thrown);
        const down = nobody();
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
        const stop = refusedIn(down.engine, shell, work, later).follow(nothing);
        await work.settled();

        // When - the engine answers, a wait left over passes, then the line is no longer followed
        down.say({ state: 'running' });
        waits.shift()?.();
        await work.settled();
        stop();

        // Then - one read only, and each wait begun cancelled
        expect(reads).toBe(1);
        expect(cancelled).toBeGreaterThanOrEqual(1);
    });

    test('the end of the follow stops the wait begun while nobody answers', async () => {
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

    test("the fleet's line carries why the process started no engine, at the instant of its read, and no refusal is read", async () => {
        // Given - a fleet whose engine waits, then says nobody answers, and a shell that counts its reads
        const work = working(thrown);
        let asked = 0;
        const heard: Read<EngineLine>[] = [];
        const fleet = fleetSaying([
            { kind: 'waiting' },
            { at: 7, kept: false, kind: 'read', value: { at: '/s/engine.sock', state: 'absent' } },
        ]);
        const shell = {
            app: 'Spwn',
            refused: async (): Promise<undefined> => {
                asked += 1;
                await Promise.resolve();
            },
        };

        // When - its line is followed through the refusal, the process having said why it started none
        const unplaced = 'Move Spwn to Applications.';
        const refused = refusedOn(fleet, { shell, unplaced, work });
        refused.engine((read) => {
            heard.push(read);
        });
        await work.settled();

        // Then - the wait passes as it is, the line says why, the shell was not asked, and the other reads are the fleet's
        const value = { at: '/s/engine.sock', state: 'absent', unplaced };
        expect([heard, asked]).toStrictEqual([
            [{ kind: 'waiting' }, { at: 7, kept: false, kind: 'read', value }],
            0,
        ]);
        expect([refused.devices, refused.source]).toStrictEqual([fleet.devices, fleet.source]);
    });
});
