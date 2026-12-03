import type { Hold } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { marked } from '../marked.ts';
import { held } from '../modes.ts';
import { cleared, grounded, heldAt, real, short, swapped } from './__setup__/ground.ts';

const came = import.meta.dir;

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
});
