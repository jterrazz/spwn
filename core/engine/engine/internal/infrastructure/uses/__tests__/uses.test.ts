import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import type { Files } from '../../../../../system/contract/files.ts';
import { renames, useFolder } from '../../../../contract/use.ts';
import { Folder } from '../uses.ts';

const made: string[] = [];

afterEach(() => {
    for (const home of made.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the door of a home that refuses to write the choice of one terminal, as when it is held or changed under it.
function holding(files: Files, refusing: string): Files {
    const write: Files['write'] = async (context, name, put) => {
        if (basename(name) === refusing) {
            throw new Error('held');
        }
        await files.write(context, name, put);
    };
    return new Proxy(files, {
        get: (target, key) => {
            if (key === 'write') {
                return write;
            }
            const value: unknown = Reflect.get(target, key);
            if (typeof value !== 'function') {
                return value;
            }
            const bound: unknown = value.bind(target);
            return bound;
        },
    });
}

// value: a home whose four terminals each chose a machine, and the folder of their choices, its door refusing to write
// the choice `refusing`, and with it `free`, whose door refuses none.
function folder(refusing: string): {
    readonly chosen: Folder;
    readonly free: Folder;
    readonly kept: string;
} {
    const temporary = realpathSync(tmpdir());
    const home = mkdtempSync(join(temporary, 'uses-'));
    made.push(home);
    const state = join(home, '.local/state/spwn-next');
    const kept = join(state, useFolder);
    mkdirSync(kept, { mode: 0o700, recursive: true });
    for (const [terminal, choice] of [
        ['t1', '{"machine":"build","since":"2026-11-30T14:02:00Z"}'],
        ['t2', '{"machine":"lab","before":"build"}'],
        ['t3', '{"machine":"lab"}'],
        ['t4', '{"machine":"build"}'],
    ] as const) {
        writeFileSync(join(kept, terminal), `${choice}\n`, { mode: 0o600 });
    }
    const door = async (refused: string): Promise<readonly [string, Files]> => {
        const told = await createSystem(kernel).opened(state, home);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        const files = await told.local.files(home);
        return [home, holding(files, refused)];
    };
    const chosen = new Folder({ home: async () => await door(refusing), state });
    return { chosen, free: new Folder({ home: async () => await door(''), state }), kept };
}

// value: what a file of the choices holds, or the code of its absence.
function held(kept: string, name: string): string {
    try {
        return readFileSync(join(kept, name), 'utf8');
    } catch (error) {
        return error instanceof Error && 'code' in error ? String(error.code) : String(error);
    }
}

// value: whether a work refused.
async function refusedOf(work: () => Promise<void>): Promise<boolean> {
    try {
        await work();
        return false;
    } catch {
        return true;
    }
}

describe('uses', () => {
    test('testARenameRewritesEveryChoiceThatNamesTheMachine', async () => {
        // Given - four terminals, two of which name build as used and one as before
        const { chosen, kept } = folder('');

        // When - build is renamed forge
        await chosen.follow(background(), 'build', 'forge');

        // Then - every choice that named build names forge, the others are as they were, and no file of renames is written
        expect(['t1', 't2', 't3', 't4', renames].map((one) => held(kept, one))).toStrictEqual([
            '{"machine":"forge","since":"2026-11-30T14:02:00Z"}\n',
            '{"machine":"lab","before":"forge"}\n',
            '{"machine":"lab"}\n',
            '{"machine":"forge"}\n',
            'ENOENT',
        ]);
    });

    test('testAChoiceNotRewrittenLeavesTheRenameBesideIt', async () => {
        // Given - four terminals, the choice of t4 held so it cannot be written
        const { chosen, kept } = folder('t4');

        // When - build is renamed forge, then forge kiln, then lab build
        const missed = await refusedOf(async () => {
            await chosen.follow(background(), 'build', 'forge');
        });
        const first = ['t1', 't4', renames].map((one) => held(kept, one));
        await chosen.follow(background(), 'forge', 'kiln');
        const carried = held(kept, renames);
        await chosen.follow(background(), 'lab', 'build');

        // Then - the missed rename is said and kept beside, carried to the newest name, and taken out once build is a name again
        expect(missed).toBe(true);
        expect(first).toStrictEqual([
            '{"machine":"forge","since":"2026-11-30T14:02:00Z"}\n',
            '{"machine":"build"}\n',
            '{"build":"forge"}\n',
        ]);
        expect(carried).toBe('{"build":"kiln"}\n');
        expect(held(kept, renames)).toBe('{}\n');
    });

    test('a machine made under a name another had takes the name back, and a choice of the other follows it', async () => {
        // Given - build renamed forge while the choice of t4 was held, which can be written since
        const held4 = folder('t4');
        await refusedOf(async () => {
            await held4.chosen.follow(background(), 'build', 'forge');
        });
        const before = [held(held4.kept, 't4'), held(held4.kept, renames)];

        // When - a machine is made under another name, then one named Build
        await held4.free.follow(background(), '', 'web');
        const other = held(held4.kept, renames);
        await held4.free.follow(background(), '', 'Build');

        // Then - only the second takes its name out of the renames, once t4 follows the machine it chose
        expect(before).toStrictEqual(['{"machine":"build"}\n', '{"build":"forge"}\n']);
        expect(other).toBe('{"build":"forge"}\n');
        expect([held(held4.kept, 't4'), held(held4.kept, 't3'), held(held4.kept, renames)]).toStrictEqual([
            '{"machine":"forge"}\n',
            '{"machine":"lab"}\n',
            '{}\n',
        ]);
    });
});
