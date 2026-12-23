import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../system/composition.ts';
import { compose } from '../../../composition.ts';

const file = '"file":"~/.config/spwn-next/preferences.yaml"';

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

function scratch(): string {
    const temporary = realpathSync(tmpdir());
    const folder = mkdtempSync(join(temporary, 'preferences-'));
    made.push(folder);
    return folder;
}

// value: the engine composed on a home of its own, and the preferences file of that home, written by the proof as
// the owner would; the file is left out when `says` is empty.
function preferred(says: string): {
    readonly home: string;
    readonly run: (...args: readonly string[]) => Promise<readonly [number, string, string]>;
} {
    const home = scratch();
    if (says !== '') {
        const folder = join(home, '.config', 'spwn-next');
        mkdirSync(folder, { mode: 0o700, recursive: true });
        writeFileSync(join(folder, 'preferences.yaml'), says, { mode: 0o600 });
    }
    const state = join(home, '.local', 'state', 'spwn-next');
    const core = compose({
        home: {
            files: async () => {
                const told = await createSystem(kernel).opened(state, home);
                if ('refused' in told) {
                    throw new Error(told.refused);
                }
                return await told.local.files(home);
            },
            path: home,
        },
        started: { pid: 0, since: '', socket: '' },
    });
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        home,
        run: async (...args) => {
            const [exit, answered, refused] = await program.told(background(), args);
            return [exit, answered.trim(), refused] as const;
        },
    };
}

// value: every file below a folder with its bytes, to say that a read left them as they were; the folder of the
// engine's state, which the door to the home is opened beside, aside.
function tree(root: string): ReadonlyMap<string, string> {
    const files = new Map<string, string>();
    const state = join(root, '.local');
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        if (entry.isFile() && !entry.parentPath.startsWith(state)) {
            const path = join(entry.parentPath, entry.name);
            files.set(path, readFileSync(path, 'utf8'));
        }
    }
    return files;
}

describe('preferences', () => {
    test('testNoPreferencesFileIsNoPreferenceGiven', async () => {
        // Given - a home with no preferences file
        const { home, run } = preferred('');

        // When - the preferences are read
        const [exit, answered, refused] = await run('preferences', 'show');

        // Then - the read says where the file goes and that it is not there, and writes none
        expect([exit, answered, refused]).toStrictEqual([
            0,
            `{${file},"found":false,"unread":[]}`,
            '',
        ]);
        expect(tree(home).size).toBe(0);
    });

    test('testALineTheProgramDoesNotReadIsSaidAndStopsNothing', async () => {
        // Given - a file of lines no program reads
        const says = 'tint: you\nshape: [dock]\ncolour: blue\n';
        const { home, run } = preferred(says);
        const before = tree(home);

        // When - the preferences are read
        const [exit, answered, refused] = await run('preferences', 'show');

        // Then - each line is said as a name no preference has, and the file is left byte for byte
        expect([exit, answered, refused]).toStrictEqual([
            0,
            `{${file},"found":true,"unread":[` +
                '{"key":"colour","instead":"nothing: no preference has this name, and `spwn-next preferences show` lists the ones Spwn reads"},' +
                '{"key":"shape","instead":"nothing: no preference has this name, and `spwn-next preferences show` lists the ones Spwn reads"},' +
                '{"key":"tint","instead":"nothing: no preference has this name, and `spwn-next preferences show` lists the ones Spwn reads"}]}',
            '',
        ]);
        expect(tree(home)).toStrictEqual(before);
        expect(tree(home).size).toBe(1);
    });

    test('the preferences Spwn reads are not said as lines it does not', async () => {
        // Given - a file of the three names the program reads, and of one it does not
        const { run } = preferred(
            'desktop: /usr/bin/open\neditor: /usr/bin/vim\ndevice-target: mini.local\ntint: you\n',
        );

        // When - the preferences are read
        const [exit, answered] = await run('preferences', 'show');

        // Then - only the last is said
        expect(exit).toBe(0);
        expect(answered.match(/"key":"[^"]*"/gu)).toStrictEqual(['"key":"tint"']);
    });

    test('testAPreferencesFileThatCannotBeReadFails', async () => {
        // Given - a folder where the preferences file goes
        const { home, run } = preferred('');
        mkdirSync(join(home, '.config', 'spwn-next', 'preferences.yaml'), {
            mode: 0o700,
            recursive: true,
        });

        // When - the preferences are read
        const [exit, , refused] = await run('preferences', 'show');

        // Then - the read fails naming the file, and leaves the home as it was
        expect(exit).toBe(1);
        expect(
            refused.startsWith('engine.unreadable-preferences: .config/spwn-next/preferences.yaml'),
        ).toBe(true);
        expect(tree(home).size).toBe(0);
    });

    test.each(['- name\n- colour\n', 'name: [unclosed\n'])(
        'testAFileThatIsNotLinesOfNamesIsRefused: %j',
        async (says) => {
            // Given - a file that is not one line per name
            const { run } = preferred(says);

            // When - the preferences are read
            const [exit, , refused] = await run('preferences', 'show');

            // Then - the read is refused whole, naming the file
            expect(exit).toBe(2);
            expect(
                refused.startsWith('engine.bad-preferences: .config/spwn-next/preferences.yaml'),
            ).toBe(true);
        },
    );

    test.each(['relative/home', '/home//you', '/home/./you', '/home/../you', '/home/you/'])(
        'a home that is no whole path holds no preferences file to read: %j',
        async (path) => {
            // Given - an engine whose home is named in part, or with an empty, a `.` or a `..` step
            const core = compose({
                home: {
                    files: async () => await Promise.reject(new Error('the door was opened')),
                    path,
                },
                started: { pid: 0, since: '', socket: '' },
            });

            // When - the preferences are read
            const [exit, , refused] = await new Program({ calls: core.calls, name: 'spwn' }).told(
                background(),
                ['preferences', 'show'],
            );

            // Then - no door is opened on it, and the read fails naming the file
            expect(exit).toBe(1);
            expect(refused).toBe(
                'engine.unreadable-preferences: .config/spwn-next/preferences.yaml: the home is no whole path',
            );
        },
    );
});
