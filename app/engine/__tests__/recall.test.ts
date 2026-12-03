import type { Held } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { held } from '../modes.ts';
import { recall } from '../recall.ts';
import type { Read } from '../recall.ts';
import { cleared, local, real, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

// value: the folder of the program's state under a home made for the proof, and its lock when it is made.
function stated(made: boolean): { readonly home: string; readonly state: string } {
    const home = short();
    const state = join(home, '.local', 'state', 'spwn-next');
    if (made) {
        mkdirSync(state, { mode: 0o700, recursive: true });
        writeFileSync(join(state, 'engine.lock'), '', { mode: 0o600 });
    }
    return { home, state };
}

// value: the folder of the state held as an engine holds it, by a system of the proof's own.
async function holding(home: string, state: string): Promise<Held> {
    const folder = await (await local(home, state)).held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return folder;
}

async function closed(): Promise<void> {
    await Promise.resolve();
}

describe('recall', () => {
    test('testARecallWithNoFolderMakesNothing', async () => {
        // Given - a home with no folder of the program's state
        const { home, state } = stated(false);
        let handed: Held | 'none' | undefined = 'none';
        const read: Read = async (_context, place) => {
            handed = place?.folder;
            return await Promise.resolve([[], closed] as const);
        };

        // When - the memory is recalled
        const [, done] = await recall(background(), { home, state, system: real }, read);
        await done();

        // Then - the reader is handed no folder, and nothing is made in the home
        expect([handed, readdirSync(home)]).toStrictEqual([undefined, []]);
    });

    test('testARecallBesideAnEngineIsRefusedAndReadsNothing', async () => {
        // Given - a folder of state whose lock an engine holds
        const { home, state } = stated(true);
        const folder = await holding(home, state);
        const lock = await folder.lock('engine.lock');
        let read = false;

        // When - the memory is recalled beside it
        const refused = await recall(background(), { home, state, system: real }, async () => {
            read = true;
            return await Promise.resolve([[], closed] as const);
        }).then(
            () => undefined,
            (error: unknown) => error,
        );
        if ('release' in lock) {
            await lock.release();
        }
        await folder.close();

        // Then - it is refused as a second engine is, and the reader never ran
        expect([
            'release' in lock,
            refused instanceof FailureError ? refused.mode.code : refused,
            read,
        ]).toStrictEqual([true, held.code, false]);
    });

    test('testARecallReadsInTheFolderUnderTheLockAndLeavesBoth', async () => {
        // Given - a folder of state with its lock, and the folder the process stands in
        const { home, state } = stated(true);
        const before = process.cwd();
        const other = await holding(home, state);
        let inside: string | undefined;
        let lockedMeanwhile = false;
        let madeMode: number | string | undefined;

        // When - the memory is recalled, its reader taking the lock as an engine would and making a file
        const [, done] = await recall(
            background(),
            { home, state, system: real },
            async (_context, place) => {
                inside = place?.folder.path;
                const taken = await other.lock('engine.lock');
                lockedMeanwhile = 'busy' in taken;
                if ('release' in taken) {
                    await taken.release();
                }
                const made = await place?.folder.made('made');
                madeMode = typeof made === 'object' ? made.mode % 0o1000 : made;
                return [[], closed] as const;
            },
        );
        await done();
        const after = await other.lock('engine.lock');
        if ('release' in after) {
            await after.release();
        }
        await other.close();

        // Then - it read in the folder, held against an engine, made its file its owner's alone, and left both
        expect([
            inside,
            lockedMeanwhile,
            madeMode,
            statSync(join(state, 'made')).mode % 0o1000,
            process.cwd(),
            'release' in after,
        ]).toStrictEqual([state, true, 0o600, 0o600, before, true]);
    });
});
