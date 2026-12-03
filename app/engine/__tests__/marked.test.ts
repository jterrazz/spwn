import type { Hold } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { marked } from '../marked.ts';
import { held } from '../modes.ts';
import { cleared, grounded, real, short, swapped } from './__setup__/ground.ts';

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
