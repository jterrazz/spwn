import type { Judge } from '@spwn/core/engine/system';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { inProcess } from '@spwn/core/kernel/record/process';
import { chmodSync, existsSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { Folder } from '../../../apps/desktop/src/application/fleet/gateway.ts';
import { isObject } from '../../../apps/desktop/src/infrastructure/outbound/engine/fleet/asked.ts';
import { foldersOf } from '../../../apps/desktop/src/infrastructure/outbound/engine/fleet/folders.ts';
import { openedOf } from '../../../apps/desktop/src/infrastructure/outbound/shell/folders.ts';
import { judge, folderOf as laidFolder } from '../../../apps/engine/__tests__/support/folders.ts';
import { cleared } from '../../../apps/engine/__tests__/support/ground.ts';
import { laidOut } from '../../../apps/engine/__tests__/support/laid.ts';
import { program } from '../../../apps/engine/program.ts';

afterEach(cleared);

// value: a folder of one Machinefile, by its real path.
const folderOf = (name: string): string =>
    realpathSync(
        laidFolder({ 'machinefiles/dev.yaml': "kind: machinefile\nsummary: 'Dev.'\n" }, name),
    );

// value: the program, asked as the process of the window asks it, each answer and refusal the line the engine writes.
async function engineOf(by: Judge = judge) {
    const { grounds } = await laidOut();
    const { calls } = program({ ...grounds, judged: by }).beside({ shelf: inProcess() });
    const line = async (name: string, input: Readonly<Record<string, string>>): Promise<string> => {
        const handler = calls.find((one) => one.meta().name === name);
        try {
            const answer = await handler?.invoke(given(background()), JSON.stringify(input));
            return toldLine({ answer, kind: 'answer' });
        } catch (error) {
            const failure = held(error);
            if (failure === undefined) {
                throw error;
            }
            return toldLine({ failure, kind: 'failure' });
        }
    };
    // value: a folder chosen in the panel, then what the window says of it.
    const open = async (path: string): Promise<string> => {
        const became = openedOf(await line('sources.open', { free: 'true', path }), 'Spwn');
        return became.state === 'refused' ? became.why : became.state;
    };
    // value: the folders opened, as the window hears them.
    const all = async () => {
        const told: unknown = JSON.parse(await line('library.list', {}));
        return foldersOf(isObject(told) ? told.answer : undefined) ?? [];
    };
    const listed = async (): Promise<readonly Folder[]> => {
        const folders = await all();
        return folders.filter(({ own }) => !own);
    };
    const own = async (): Promise<string> => {
        const folders = await all();
        return folders.find((one) => one.own)?.path ?? '';
    };
    return { listed, open, own };
}

// value: each state the disk can leave a folder in, and the folder that is then chosen.
const states: Readonly<Record<string, (path: string) => string>> = {
    link: (path) => {
        symlinkSync(path, `${path}-link`);
        return `${path}-link`;
    },
    missing: (path) => {
        rmSync(path, { recursive: true });
        return path;
    },
    others: (path) => {
        chmodSync(path, 0o777);
        return path;
    },
    rights: (path) => {
        chmodSync(path, 0o000);
        return path;
    },
};

// value: a folder left in one of these states, and its rights back after what is done with it, so it can be cleared.
async function leftIn<Value>(
    state: string,
    path: string,
    done: (chosen: string) => Promise<Value>,
): Promise<Value> {
    try {
        return await done(states[state]?.(path) ?? path);
    } finally {
        if (existsSync(path)) {
            chmodSync(path, 0o700);
        }
    }
}

// value: the real judge, and a system that refuses every read below one folder as macOS does of one it keeps closed.
const macos = (path: string): Judge => ({
    ...judge,
    real: async (one) => (one === path ? undefined : await judge.real(one)),
});

describe('folders', () => {
    test.each([
        ['link', 'This is a link to a folder. Choose the folder itself.'],
        ['missing', 'This folder is no longer there.'],
        ['others', 'Other people can change this folder'],
        ['rights', 'You do not have the right to read this folder.'],
    ])(
        'a folder left %s is refused in the words of the window when it is chosen',
        async (...told) => {
            // Given - a real folder in that state, and the engine
            const [state, words] = told;
            const path = folderOf('lab');
            const { open } = await engineOf();

            // When - it is chosen in the panel
            const said = await leftIn(state, path, open);

            // Then - why, with no word of a command line nor of the engine's own
            expect(said).toStartWith(words);
            expect(said).not.toMatch(/chmod|--|source/u);
        },
    );

    test('a folder macOS keeps closed says macOS, and where to allow it', async () => {
        // Given - a folder that stands, with its rights, and that the system reaches by no path
        const path = folderOf('lab');
        const { open } = await engineOf(macos(path));

        // When - it is chosen in the panel
        const said = await open(path);

        // Then - the cause the engine gave is the one said
        expect(said).toStartWith(
            'macOS does not let Spwn read this folder. Allow Spwn in System Settings',
        );
    });

    test('a folder open already, one’s own home and a disk are refused in plain words', async () => {
        // Given - a folder open
        const path = folderOf('Été de Jean');
        const { open, own } = await engineOf();
        const first = await open(path);

        // When - it is chosen again, then the whole disk, then the person's own folder
        const said = [await open(path), await open('/'), await open(await own())];

        // Then - each says what it is
        expect(first).toBe('opened');
        expect(said[0]).toBe('This folder is already open.');
        expect(said[1]).toStartWith('Choose another folder. Spwn opens any folder of yours');
        expect(said[2]).toBe('Your own folder is always open.');
    });

    test('a folder whose name holds a new line is refused with the way out', async () => {
        // Given - such a folder
        const path = folderOf('a\nb');
        const { listed, open } = await engineOf();

        // When - it is chosen in the panel
        const said = await open(path);

        // Then - it is to be renamed, and no folder is open
        expect(said).toStartWith('The name of this folder, or of one around it, holds a tab');
        expect(said).toEndWith('Rename it, then open it again.');
        await expect(listed()).resolves.toStrictEqual([]);
    });

    test('a closed folder inside an open one is said in the words of the window', async () => {
        // Given - a folder open, whose Machinefiles nobody may then read
        const path = folderOf('lab');
        const { listed, open } = await engineOf();
        await open(path);

        // When - the folders are listed
        const inside = join(path, 'machinefiles');
        const folders = await leftIn('rights', inside, async () => await listed());

        // Then - the folder is read, and says which part of it is not, and what to do
        expect(folders.map(({ faults, files, unheard }) => [faults, files, unheard])).toStrictEqual(
            [
                [
                    [
                        'machinefiles: you do not have the right to read it. In Finder, choose File, Get Info, and under Sharing & Permissions give yourself Read only.',
                    ],
                    [],
                    undefined,
                ],
            ],
        );
    });

    test.each(['missing', 'others', 'rights'])(
        'a folder open, then left %s, is listed so',
        async (state) => {
            // Given - a folder open
            const path = folderOf('lab');
            const { listed, open } = await engineOf();
            await open(path);

            // When - it is left in that state
            const folders = await leftIn(state, path, async () => await listed());

            // Then - the window has its words for it
            expect(folders.map(({ unheard }) => unheard)).toStrictEqual([{ kind: state }]);
        },
    );

    test('a file that is not read says why in the words of the window, and its folder is read', async () => {
        // Given - a folder open, and its one file
        const path = folderOf('lab');
        const file = join(path, 'machinefiles/dev.yaml');
        const { listed, open } = await engineOf();
        await open(path);

        // When - others may write the file, then nobody may read it, then a link takes its place
        chmodSync(file, 0o666);
        const others = await listed();
        chmodSync(file, 0o000);
        const rights = await listed();
        rmSync(file);
        symlinkSync('/etc/hosts', file);
        const link = await listed();

        // Then - each is said of the file alone
        const said = [others, rights, link].flat().flatMap(({ files, unheard }) => [
            unheard,
            files
                .flatMap(({ faults }) => faults)
                .join(' ')
                .split(/[,.]/u)[0],
        ]);
        expect(said).toStrictEqual([
            undefined,
            'other people can change it',
            undefined,
            'you do not have the right to read it',
            undefined,
            'it is a link',
        ]);
    });
});
