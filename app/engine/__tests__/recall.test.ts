import type { Held } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { held } from '../modes.ts';
import { recall } from '../recall.ts';
import type { Read } from '../recall.ts';
import { cleared, heldAt, real, short } from './__setup__/ground.ts';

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

async function closed(): Promise<void> {
    await Promise.resolve();
}

describe('recall', () => {
    test('testARecallWithNoFolderMakesNothing', async () => {
        // Given - a home with no folder of the program's state
        const { home, state } = stated(false);
        const handed: (Held | undefined)[] = [];
        const read: Read = async (_context, place) => {
            handed.push(place?.folder);
            return await Promise.resolve([[], closed] as const);
        };

        // When - the memory is recalled
        const [, done] = await recall(background(), { home, state, system: real }, read);
        await done();

        // Then - the reader is handed no folder, once, and nothing is made in the home
        expect([handed, readdirSync(home)]).toStrictEqual([[undefined], []]);
    });

    test('testARecallBesideAnEngineIsRefusedAndReadsNothing', async () => {
        // Given - a folder of state whose lock an engine holds
        const { home, state } = stated(true);
        const folder = await heldAt(home, state);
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
        const other = await heldAt(home, state);
        let inside: string | undefined;
        let standing: string | undefined;
        let lockedMeanwhile = false;
        let madeMode: number | string | undefined;

        // When - the memory is recalled, its reader taking the lock as an engine would and making a file
        const [, done] = await recall(
            background(),
            { home, state, system: real },
            async (_context, place) => {
                inside = place?.folder.path;
                standing = process.cwd();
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

        // Then - read in the folder, the process never moved into it, held, its file its owner's alone, both left
        expect([
            inside,
            standing,
            lockedMeanwhile,
            madeMode,
            statSync(join(state, 'made')).mode % 0o1000,
            process.cwd(),
            'release' in after,
        ]).toStrictEqual([state, before, true, 0o600, 0o600, before, true]);
    });

    test('a recall where the folder of state stands makes in it only the folder its door is loaded from, left empty', async () => {
        // Given - a folder of state with its lock and nothing else, no engine and no door ever loaded from it
        const { home, state } = stated(true);
        const before = readdirSync(state).toSorted();

        // When - the memory is recalled, its reader making nothing
        const [, done] = await recall(
            background(),
            { home, state, system: real },
            async () => await Promise.resolve([[], closed] as const),
        );
        await done();

        // Then - the lock, and the door's folder at 0700 with no door left in it; nothing else in the home
        expect([
            before,
            readdirSync(state).toSorted(),
            readdirSync(join(state, 'door')),
            statSync(join(state, 'door')).mode % 0o1000,
            readdirSync(home),
        ]).toStrictEqual([['engine.lock'], ['door', 'engine.lock'], [], 0o700, ['.local']]);
    });

    test('a recall whose read throws lets go of the lock and the folder, and says what the read said', async () => {
        // Given - a folder of state with its lock, and a reader that throws
        const { home, state } = stated(true);
        const other = await heldAt(home, state);
        const thrown = new Error('the memory could not be read');

        // When - the memory is recalled
        const refused = await recall(background(), { home, state, system: real }, async () => {
            await Promise.resolve();
            throw thrown;
        }).then(
            () => undefined,
            (error: unknown) => error,
        );
        const after = await other.lock('engine.lock');
        if ('release' in after) {
            await after.release();
        }
        await other.close();

        // Then - the read's error is what the recall says, and an engine may take the lock at once
        expect([refused, 'release' in after]).toStrictEqual([thrown, true]);
    });
});
