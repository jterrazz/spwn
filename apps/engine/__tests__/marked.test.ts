import type { Hold } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { Database } from 'bun:sqlite';
import { chmodSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { marked, refusedIn } from '../marked.ts';
import { held, unplaced } from '../modes.ts';
import { told } from '../opening.ts';
import { entry, stateOf } from './__setup__/entry.ts';
import { cleared, grounded, heldAt, real, short, swapped } from './__setup__/ground.ts';

const came = process.cwd();

// value: the words of `memory.other-shape` as the memory declares them.
const OTHER_SHAPE = {
    repair: 'open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again',
    when: 'the memory holds a shape this build does not bring forward, of a later release, a build of development or another program, so this build neither reads it nor writes over it',
};

// value: the engine's entry run in a home with its input ended at once, so a start it does not refuse ends well.
function ranIn(home: string): Bun.SyncSubprocess<'pipe', 'pipe'> {
    return Bun.spawnSync([process.execPath, entry], {
        env: { HOME: home },
        stdin: 'ignore',
        timeout: 10_000,
    });
}

// value: the first line of the lock, read as JSON, none when it is no JSON.
function markOf(home: string): unknown {
    const [first] = readFileSync(join(stateOf(home), 'engine.lock'), 'utf8').split('\n');
    try {
        const read: unknown = JSON.parse(first ?? '');
        return read;
    } catch {
        return undefined;
    }
}

// value: a memory of another shape laid where the engine keeps its own: a database of SQLite stamped 7, its owner's
// alone, the one the engine made before set aside by the proof.
function otherShaped(home: string): void {
    for (const name of ['memory.db', 'memory.db-wal', 'memory.db-shm']) {
        rmSync(join(stateOf(home), name), { force: true });
    }
    const memory = join(stateOf(home), 'memory.db');
    const other = new Database(memory);
    other.run('CREATE TABLE kept (key TEXT)');
    other.run('PRAGMA user_version = 7');
    other.close();
    chmodSync(memory, 0o600);
}

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: a stream held by whose end the proof decides, as the stdin Spwn Next holds open.
function holding(): { readonly end: () => Promise<void>; readonly hold: Hold } {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ended = async (): Promise<void> => {
        resolve(undefined);
        await promise;
    };
    return { end: ended, hold: { ended: promise, release: ended } };
}

// value: a home of the proof's own, the engine's folder of state in it held by the proof.
async function attacking(): Promise<{
    readonly folder: Awaited<ReturnType<typeof heldAt>>;
    readonly home: string;
    readonly state: string;
}> {
    const home = short();
    const state = join(home, '.local', 'state', 'spwn-next');
    return { folder: await heldAt(home, state), home, state };
}

async function bound(path: string): Promise<void> {
    for (let tries = 0; tries < 100; tries += 1) {
        if (lstatSync(path, { throwIfNoEntry: false }) !== undefined) {
            return;
        }
        await Bun.sleep(20);
    }
}

describe('marked', () => {
    test('testARefusedBindLeavesNoPidInTheLock', async () => {
        // Given - an engine holding its folder and its lock, then a link swapped in at the folder's path
        const g = await grounded();
        process.chdir(g.p.fields.home);
        const lock = await g.folder.lock('engine.lock');
        swapped(g);
        const opening = 'release' in lock ? await g.p.opened(g.folder, lock, 4242) : undefined;
        const mark = readFileSync(join(g.aside, 'engine.lock'), 'utf8');
        if ('release' in lock) {
            await lock.release();
        }
        await g.folder.close();

        // Then - the engine is refused at its bind, and wrote no pid in the lock
        expect([opening !== undefined && 'refused' in opening, mark]).toStrictEqual([true, '']);
    });

    test('the lock holds the pid of the engine once its socket is bound, and a second engine is told that pid', async () => {
        // Given - an engine started on the real system, then a second one on the same state
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = holding();
        const first = new Process({
            calls: [],
            held: () => stream.hold,
            home,
            state,
            system: real,
        });
        const running = first.run(background());
        await bound(first.socket());
        const mark = readFileSync(join(state, 'engine.lock'), 'utf8');
        const second = await new Process({ calls: [], home, state, system: real }).run(
            background(),
        );
        await stream.end();
        await running;

        // Then - the lock holds the pid on one line, and the second engine's refusal ends with it
        expect([mark, second?.message]).toStrictEqual([
            `${String(process.pid)}\n`,
            `${held.code}: ${first.socket()}: pid ${String(process.pid)}`,
        ]);
    });

    test('a pid the lock refuses to hold unbinds the socket, and refuses the start', async () => {
        // Given - a held folder, and a lock whose mark the system refuses
        const g = await grounded();
        const refusing = { mark: async () => await Promise.resolve('the disk is full') };

        // When - the engine binds its socket and marks the lock
        const opening = await g.p.opened(g.folder, refusing, 4242);
        const left = lstatSync(g.p.socket(), { throwIfNoEntry: false });
        await g.folder.close();

        // Then - the start is refused with the sentence, and no socket is left at its place
        expect(['refused' in opening && opening.refused.message, left]).toStrictEqual([
            `engine.unplaced: ${g.p.state}: the disk is full`,
            undefined,
        ]);
    });

    test('an engine that took the lock and has not bound yet is never named by the pid of a dead engine, nor by none', async () => {
        // Given - a lock a dead engine marked, and an engine that took it and waits in the opening of its memory
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        mkdirSync(state, { mode: 0o700, recursive: true });
        writeFileSync(join(state, 'engine.lock'), '777777\n', { mode: 0o600 });
        const gate = Promise.withResolvers<undefined>();
        const reached = Promise.withResolvers<undefined>();
        const stream = holding();
        const first = new Process({
            calls: [],
            held: () => stream.hold,
            home,
            remember: async () => {
                reached.resolve(undefined);
                await gate.promise;
                return async () => {
                    await Promise.resolve();
                };
            },
            state,
            system: real,
        });
        const running = first.run(background());
        await reached.promise;

        // When - a second engine starts on the same state, and the first is let go
        const second = await new Process({ calls: [], home, state, system: real }).run(
            background(),
        );
        const mark = readFileSync(join(state, 'engine.lock'), 'utf8');
        gate.resolve(undefined);
        await stream.end();
        await running;

        // Then - the second is refused as held, naming the socket alone, and the lock holds no dead pid
        expect([second?.message, mark.trim()]).toStrictEqual([
            `${held.code}: ${first.socket()}`,
            '',
        ]);
    });

    test('a start refused by a lock marked with the pid of a process that is gone names the socket alone, never that pid', async () => {
        // Given - the lock held by the proof and marked with the pid of a process that ended
        const g = await attacking();
        const gone = Bun.spawnSync(['/bin/sh', '-c', 'exit 0']).pid;
        const lock = await g.folder.lock('engine.lock');
        if ('release' in lock) {
            await marked(lock, gone);
        }

        // When - an engine starts on that state
        const second = await new Process({
            calls: [],
            home: g.home,
            state: g.state,
            system: real,
        }).run(background());
        if ('release' in lock) {
            await lock.release();
        }
        await g.folder.close();

        // Then - refused as held, by the socket alone
        expect(second?.message).toBe(`${held.code}: ${join(g.state, 'engine.sock')}`);
    });

    test('a start refused by a lock marked with the pid of a process that lives names that pid', async () => {
        // Given - the lock held by the proof and marked with its own pid
        const g = await attacking();
        const lock = await g.folder.lock('engine.lock');
        if ('release' in lock) {
            await marked(lock, process.pid);
        }

        // When - an engine starts on that state
        const second = await new Process({
            calls: [],
            home: g.home,
            state: g.state,
            system: real,
        }).run(background());
        if ('release' in lock) {
            await lock.release();
        }
        await g.folder.close();

        // Then - refused as held, by the socket and the pid that lives
        expect(second?.message).toBe(
            `${held.code}: ${join(g.state, 'engine.sock')}: pid ${String(process.pid)}`,
        );
    });

    test('a lock that held a longer pid reads as the new one alone once it is marked again', async () => {
        // Given - a lock marked with seven figures, let go, then taken and marked with two
        const g = await grounded();
        const before = await g.folder.lock('engine.lock');
        if ('release' in before) {
            await marked(before, 1_234_567);
            await before.release();
        }
        const after = await g.folder.lock('engine.lock');
        const unmarked = 'release' in after ? await marked(after, 42) : 'not taken';
        const again = await g.folder.lock('engine.lock');
        const read = readFileSync(join(g.p.state, 'engine.lock'), 'utf8');
        if ('release' in after) {
            await after.release();
        }
        await g.folder.close();

        // Then - a second taker is told the holder is 42, and nothing of the longer pid is left in the file
        expect([unmarked, again, read]).toStrictEqual([
            undefined,
            { busy: true, holder: '42' },
            '42\n\n\n\n\n\n',
        ]);
    });

    test('a refusal handed to the lock is left there by its code, and a start that ran leaves none', async () => {
        // Given - a lock that keeps what it is marked with
        const marks: string[] = [];
        const lock = {
            mark: async (text: string): Promise<string | undefined> => {
                marks.push(text);
                await Promise.resolve();
                return undefined;
            },
        };
        const refusal = held.of('/s/engine.sock: pid 41');

        // When - a refused start and a start that ran each hand what they became
        const refused = await refusedIn(lock, 4242, refusal);
        const ran = await refusedIn(lock, 4242, undefined);

        // Then - the refusal handed on as it was, and one line of JSON in the lock: the pid, the code and the words
        const { code, repair, when } = held;
        expect([refused === refusal, ran, marks]).toStrictEqual([
            true,
            undefined,
            [
                `${JSON.stringify({ pid: 4242, refused: { code, repair, subject: '/s/engine.sock: pid 41', when } })}\n`,
            ],
        ]);
    });

    test('a refusal with a cause is left in the lock with the very words the stream of errors tells', async () => {
        // Given - a refusal the system caused, one another refusal caused, and one whose subject says its cause
        const marks: string[] = [];
        const lock = {
            mark: async (text: string): Promise<string | undefined> => {
                marks.push(text);
                await Promise.resolve();
                return undefined;
            },
        };
        const { code, repair, when } = unplaced;
        const refusals = [
            unplaced.because('memory.db', new Error('no such column: at')),
            unplaced.because('memory.db', held.of('pid 41')),
            unplaced.because('memory.db: disk full', new Error('disk full')),
        ];

        // When - each is left in the lock
        for (const refusal of refusals) {
            await refusedIn(lock, 4242, refusal);
        }

        // Then - the mark holds the subject with its cause, so its words are those the engine said
        const said = refusals.map((refusal) =>
            told(refusal)
                .split('\n')[0]
                ?.slice(when.length + 2),
        );
        expect(marks.map((mark): unknown => JSON.parse(mark))).toStrictEqual(
            said.map((subject) => ({ pid: 4242, refused: { code, repair, subject, when } })),
        );
        expect(said[0]).toBe('memory.db: no such column: at');
    });

    test('a memory of another shape refuses the start, said with its repair, and leaves memory.other-shape in the lock', () => {
        // Given - a home whose engine started once, then whose memory is one of another shape
        const home = short();
        const first = ranIn(home);
        otherShaped(home);

        // When - the engine is started again in it
        const refused = ranIn(home);

        // Then - the first ended well; the second refused, said so, and left its pid and its code in the lock
        const said = refused.stderr.toString();
        const subject =
            /memory\.db: shape 7, and this build reads \d+/v.exec(said)?.[0] ?? 'no subject';
        expect([first.exitCode, refused.exitCode === 0, said, markOf(home)]).toStrictEqual([
            0,
            false,
            `${OTHER_SHAPE.when}: ${subject}\n  repair: ${OTHER_SHAPE.repair}\n`,
            {
                pid: refused.pid,
                refused: {
                    code: 'memory.other-shape',
                    repair: OTHER_SHAPE.repair,
                    subject,
                    when: OTHER_SHAPE.when,
                },
            },
        ]);
    }, 20_000);
});
