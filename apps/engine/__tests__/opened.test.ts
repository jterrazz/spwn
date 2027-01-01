import { judgeOf, realKernel } from '@spwn/core/engine/system';
import type { Judge } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import {
    chmodSync,
    linkSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { program } from '../program.ts';
import type { Beside } from '../program.ts';
import { cleared, short } from './support/ground.ts';
import { asked, gitIn, laidOut, lay } from './support/laid.ts';

afterEach(cleared);

// value: the judge of the real kernel, whose process no proof here ends.
const judge = judgeOf(
    realKernel((code) => {
        throw new Error(`the proof asked to end with ${String(code)}`);
    }),
);

type Opened = { readonly above: string; readonly beside: Beside; readonly data: string };

// value: the program over an empty home and an empty folder of the owner, judging folders by the judge handed.
async function judged(by: Judge = judge): Promise<Opened> {
    const { above, grounds } = await laidOut();
    const channels = [grounds.data, join(above, 'home', '.local/share/spwn')];
    const beside = program({ ...grounds, channels, judged: by }).beside({ shelf: inProcess() });
    return { above, beside, data: grounds.data };
}

// value: a folder of files, each made its user's alone to write, whatever the mask of the computer that lays them.
function folderOf(files: Readonly<Record<string, string>>, name = 'fleet'): string {
    const root = join(short(), name);
    mkdirSync(root, { recursive: true });
    for (const [path, text] of Object.entries(files)) {
        lay(join(root, path), text);
    }
    for (const one of ['', ...readdirSync(root, { recursive: true, encoding: 'utf8' })]) {
        const at = join(root, one);
        chmodSync(at, lstatSync(at).isDirectory() ? 0o755 : 0o644);
    }
    return root;
}

// value: everything a folder holds: each path, its rights, when it was written, and its bytes.
function heldIn(root: string): readonly string[] {
    return readdirSync(root, { recursive: true, encoding: 'utf8' })
        .toSorted()
        .map((name) => {
            const at = join(root, name);
            const stand = lstatSync(at);
            const text = stand.isFile() ? readFileSync(at, 'utf8') : '';
            return [name, stand.mode, stand.mtimeMs, text].join(' ');
        });
}

// value: everything a refusal says, down to its first cause.
function chain(error: unknown): string {
    return error instanceof Error ? [error.message, chain(error.cause)].join(' <- ') : '';
}

const lint = "kind: plugin\nsummary: 'Lint.'\n";
const dev = "kind: machinefile\nsummary: 'Dev.'\n";

describe('opened', () => {
    // invariant: a folder is read as it is on disk: an edit nobody committed shows in the next read, with no other
    // command, and nothing the folder keeps for git is read.
    test('an edit nobody committed is read at once', async () => {
        // Given - a git folder opened at its one commit
        const path = folderOf({ 'plugins/lint.yaml': lint });
        gitIn(path, 'init', '-q');
        gitIn(path, 'add', '-A');
        gitIn(path, 'commit', '-q', '-m', 'one');
        const { beside } = await judged();
        const opened = await asked(beside, 'sources.open', { path });

        // When - its plugin is edited, and committed by nobody
        writeFileSync(join(path, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Edited.'\n");
        const shown = await asked(beside, 'library.show', { name: '@fleet/lint' });

        // Then - the edit is what is read, and no commit is said
        expect(opened).toStrictEqual({
            refused: false,
            said: JSON.stringify({ name: 'fleet', path, files: 1, faults: [] }),
        });
        expect([
            shown.refused,
            shown.said.includes('Edited.'),
            shown.said.includes('commit'),
        ]).toStrictEqual([false, true, false]);
    });

    // invariant: a folder is read by the files alone: no program is started to open one, to list it nor to read it,
    // though it is a git repository.
    test('no program is started to read a folder', async () => {
        // Given - a git folder, and a count of the programs the process starts since
        const path = folderOf({ 'machinefiles/dev.yaml': dev, 'plugins/lint.yaml': lint });
        gitIn(path, 'init', '-q');
        const { beside } = await judged();
        const starts = [vi.spyOn(Bun, 'spawn'), vi.spyOn(Bun, 'spawnSync')];

        // When - it is opened, listed twice and read, and its sources are listed
        const asks = [
            await asked(beside, 'sources.open', { path }),
            await asked(beside, 'library.list', {}),
            await asked(beside, 'library.list', {}),
            await asked(beside, 'library.show', { name: '@fleet/lint' }),
            await asked(beside, 'sources.list', {}),
        ];
        const started = starts.map((one) => one.mock.calls.length);
        for (const one of starts) {
            one.mockRestore();
        }

        // Then - each answered, and none was started
        expect(asks.map((one) => one.refused)).toStrictEqual(asks.map(() => false));
        expect(started).toStrictEqual([0, 0]);
    });

    // invariant: any folder opens, an empty one too, and opening one writes nothing in it.
    test.each([
        [
            'a folder of notes',
            { 'README.md': '# Notes\n', 'docs/one.md': 'one\n', 'notes.txt': 'n\n' },
        ],
        ['an empty folder', {}],
    ])('%s opens, and nothing is written in it', async (_which, files) => {
        // Given - the folder, and what it holds
        const path = folderOf(files);
        const before = heldIn(path);
        const { beside } = await judged();

        // When - it is opened, listed and read
        const opened = await asked(beside, 'sources.open', { path });
        const listed = await asked(beside, 'sources.list', {});
        await asked(beside, 'library.list', {});

        // Then - it is opened with no file of its own, and holds what it held
        expect([opened, listed].map((one) => one.said)).toStrictEqual([
            JSON.stringify({ name: 'fleet', path, files: 0, faults: [] }),
            JSON.stringify({ sources: [{ name: 'fleet', path }] }),
        ]);
        expect(heldIn(path)).toStrictEqual(before);
    });

    // invariant: a folder is called what its own files call it, and `--name` decides otherwise and is told so.
    test('a folder whose files call it fleet opens as fleet, whatever its own name', async () => {
        // Given - a folder named otherwise, whose Machinefile and pack say `@fleet/`
        const path = folderOf(
            {
                'machinefiles/dev.yaml': `${dev}plugins: ['@fleet/shell', '@spwn/git']\n`,
                'packs/web.yaml': "kind: pack\nsummary: 'Web.'\nplugins: ['@fleet/shell']\n",
                'plugins/shell.yaml': lint,
            },
            'acme-machines',
        );
        const { beside } = await judged();

        // When - it is opened with a name of its owner's, opened again, closed, then opened with none
        const named = await asked(beside, 'sources.open', { name: 'mine', path });
        const twice = await asked(beside, 'sources.open', { path });
        await asked(beside, 'sources.remove', { name: 'mine' });
        const opened = await asked(beside, 'sources.open', { path });

        // Then - the first says what its files expect, the same folder opens once, and the last is that name
        expect(twice.said).toStartWith('library.taken');
        expect(JSON.parse(named.said)).toMatchObject({ expects: 'fleet', name: 'mine' });
        expect(JSON.parse(opened.said)).toStrictEqual({
            faults: [],
            files: 3,
            name: 'fleet',
            path,
        });
    });

    // invariant: a file another could have written is refused by its name, with the one line that sets rights right,
    // and never hides the files beside it nor the folders beside its own.
    test('a link, a second name and a file others write are each refused by name, beside what is read', async () => {
        // Given - two folders open, one of which then takes a link, a second name and a file its group writes
        const secret = join(short(), 'secret.yaml');
        writeFileSync(secret, "kind: plugin\nsummary: 'the secret outside'\n");
        const path = folderOf({ 'plugins/lint.yaml': lint, 'plugins/shared.yaml': lint });
        const other = folderOf({ 'machinefiles/dev.yaml': dev }, 'other');
        const { beside } = await judged();
        await asked(beside, 'sources.open', { path });
        await asked(beside, 'sources.open', { path: other });
        symlinkSync(secret, join(path, 'plugins/linked.yaml'));
        linkSync(secret, join(path, 'plugins/twice.yaml'));
        chmodSync(join(path, 'plugins/shared.yaml'), 0o664);

        // When - the Library is listed
        const listed = await asked(beside, 'library.list', {});

        // Then - each is said by its name, the shared one with its line, and the rest is listed
        expect(listed.said).not.toContain('secret outside');
        expect(listed.said).toContain(`${path}/plugins/linked.yaml is a link`);
        expect(listed.said).toContain('plugins/twice.yaml');
        expect(listed.said).toContain(`chmod -R go-w ${path}`);
        expect([
            listed.refused,
            listed.said.includes('@fleet/lint'),
            listed.said.includes('@other/dev'),
        ]).toStrictEqual([false, true, true]);
    });

    // invariant: a link in the files of a plugin is refused by its name when the plugin takes it, and never followed; one it
    // does not take refuses nothing.
    test('a link among the files of a plugin is refused by its name', async () => {
        // Given - a folder whose plugin takes a file that is a link to a file outside
        const secret = join(short(), 'secret');
        writeFileSync(secret, 'the secret outside\n');
        const path = folderOf({
            'plugins/shell/files/other': 'x\n',
            'plugins/shell/plugin.yaml':
                "kind: plugin\nsummary: 'Shell.'\nfiles:\n  - {source: files/rc, target: ~/.rc}\n",
        });
        symlinkSync(secret, join(path, 'plugins/shell/files/rc'));
        const { beside } = await judged();
        await asked(beside, 'sources.open', { path });

        // When - the plugin is read, then the link it takes, as a plan reads them
        const [, found] = await beside.plugin(background(), '@fleet/shell');
        const read = await beside.file(background(), '@fleet/shell', 'files/rc').catch(chain);

        // Then - it names the link, and never what it leads to
        expect(found).toBe(true);
        expect(read).toContain(`${path}/plugins/shell/files/rc is a link`);
        expect(String(read)).not.toContain('the secret outside');
    });

    // invariant: a folder of another user, or that others write, is opened by nobody, and one that turned so after it
    // was opened is listed with its fault while the others are read.
    test('a folder of another user or that others write is refused, and never hides the others', async () => {
        // Given - a folder, a judge that says another user holds `theirs`, and a folder the group writes
        const mine = folderOf({ 'plugins/lint.yaml': lint });
        const theirs = folderOf({ 'plugins/lint.yaml': lint }, 'theirs');
        const shared = folderOf({ 'plugins/lint.yaml': lint }, 'shared');
        chmodSync(shared, 0o775);
        const { beside } = await judged({
            ...judge,
            stand: async (path) => {
                const stand = await judge.stand(path);
                return stand !== undefined && path.startsWith(theirs)
                    ? { ...stand, uid: judge.uid + 1 }
                    : stand;
            },
        });

        // When - each is opened, then the first is given to its group and all is listed
        const told = [
            await asked(beside, 'sources.open', { path: mine }),
            await asked(beside, 'sources.open', { path: theirs }),
            await asked(beside, 'sources.open', { path: shared }),
        ];
        const last = folderOf({ 'plugins/lint.yaml': lint }, 'last');
        await asked(beside, 'sources.open', { path: last });
        chmodSync(mine, 0o775);
        const listed = await asked(beside, 'library.list', {});

        // Then - the two are refused in one sentence, and the first is a fault beside the last
        expect(told.map((one) => one.refused)).toStrictEqual([false, true, true]);
        expect(told[1]?.said).toMatch(
            new RegExp(`^library\\.folder-foreign.*${theirs} belongs to another user`, 'u'),
        );
        expect(told[2]?.said).toContain(`chmod -R go-w ${shared}`);
        expect([listed.refused, listed.said.includes('@last/lint')]).toStrictEqual([false, true]);
        expect(listed.said).toContain(`chmod -R go-w ${mine}`);
    });

    // invariant: no folder that holds everything, nor the data of Spwn, is ever opened, by its path or through a link.
    test('the disk, the home, the data of Spwn and a link are refused, and nothing is opened', async () => {
        // Given - the data of both channels, and a link to a folder of files
        const { above, beside, data } = await judged();
        const other = join(above, 'home', '.local/share/spwn');
        lay(join(other, 'kept/plugins/lint.yaml'), lint);
        lay(join(data, 'kept/plugins/lint.yaml'), lint);
        const alias = join(short(), 'alias');
        symlinkSync(data, alias);
        const linked = join(short(), 'linked');
        symlinkSync(folderOf({}), linked);

        // When - each is opened
        const told: string[] = [];
        for (const path of [
            '/',
            join(above, 'home'),
            join(above, 'home', '.local'),
            join(other, 'kept'),
            join(alias, 'kept'),
            linked,
        ]) {
            const { refused, said } = await asked(beside, 'sources.open', { name: 'any', path });
            told.push(refused ? (said.split(':', 1)[0] ?? '') : 'opened');
        }

        // Then - each is refused, and none is kept
        expect(told).toStrictEqual([
            ...Array.from({ length: 5 }, () => 'library.folder-refused'),
            'library.folder-foreign',
        ]);
        await expect(asked(beside, 'sources.list', {})).resolves.toStrictEqual({
            refused: false,
            said: '{"sources":[]}',
        });
    });

    // invariant: a folder that moved stays in the list with its fault, under its name, and opens again at its new path.
    test('a folder that is gone stays listed and opens again under its name', async () => {
        // Given - an open folder, then taken away, and the same files elsewhere
        const { beside } = await judged();
        const path = folderOf({ 'plugins/lint.yaml': lint });
        await asked(beside, 'sources.open', { path });
        rmSync(path, { recursive: true });
        const moved = folderOf({ 'plugins/lint.yaml': lint }, 'moved');

        // When - it is listed, then opened where it is
        const listed = await asked(beside, 'sources.list', {});
        const again = await asked(beside, 'sources.open', { name: 'fleet', path: moved });

        // Then - it was said missing, and its name leads to the new path
        const missing: unknown = expect.stringContaining(path);
        expect(JSON.parse(listed.said)).toMatchObject({
            sources: [{ fault: missing, name: 'fleet' }],
        });
        expect(JSON.parse(again.said)).toMatchObject({ name: 'fleet', path: moved });
    });

    // invariant: a file is made in a folder that is open and in no other shared source, and closing one takes no file.
    test('a plugin is made in an open folder, refused in what Spwn ships, and closing the folder keeps it', async () => {
        // Given - an open folder
        const { beside } = await judged();
        const path = folderOf({});
        await asked(beside, 'sources.open', { path });

        // When - a plugin is made in it, one is asked of Spwn, and the folder is closed
        const made = await asked(beside, 'library.new', { kind: 'plugin', name: '@fleet/tools' });
        const shipped = await asked(beside, 'library.new', { kind: 'plugin', name: '@spwn/tools' });
        const ended = await asked(beside, 'sources.remove', { name: 'fleet' });

        // Then - it lies in the folder, after the close too
        expect([made.refused, shipped.refused, ended.refused]).toStrictEqual([false, true, false]);
        expect(readdirSync(join(path, 'plugins'))).toStrictEqual(['tools.yaml']);
    });

    // invariant: a folder that is there and cannot be read is never said gone: what keeps it closed is said, its own
    // rights or macOS, and it keeps its name.
    test.each([
        { kept: 'its rights', mode: 0o000, says: 'your own rights do not let you read' },
        { kept: 'macOS', mode: 0o755, says: 'macOS does not let Spwn read' },
    ])('a folder kept closed by $kept is said so', async ({ mode, says }) => {
        // Given - a folder opened, then kept closed: no path leads to it, and it still stands there
        const path = folderOf({ 'machinefiles/dev.yaml': dev });
        let isShut = false;
        const { beside } = await judged({
            ...judge,
            real: async (one) => (isShut && one === path ? undefined : await judge.real(one)),
            stand: async (one) => {
                const stand = await judge.stand(one);
                return isShut && one === path && stand !== undefined ? { ...stand, mode } : stand;
            },
        });
        await asked(beside, 'sources.open', { path });
        isShut = true;

        // When - the Library is listed, and the folder opened again
        const listed = await asked(beside, 'library.list', {});
        const again = await asked(beside, 'sources.open', { path });

        // Then - each says what keeps it closed, and neither that it is not there
        expect(listed.said).toContain(`library.unreadable: fleet: ${says} ${path}`);
        expect(again).toStrictEqual({
            refused: true,
            said: `library.unreadable: ${path}: ${says} ${path}`,
        });
    });
});
