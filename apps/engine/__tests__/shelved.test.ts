import { sources } from '@spwn/core/engine/engine';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { chmodSync, linkSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { program } from '../program.ts';
import { folderOf, judged } from './support/folders.ts';
import { cleared, short } from './support/ground.ts';
import { asked, gitIn, laidOut, lay } from './support/laid.ts';

const context = background();
const decoder = new TextDecoder();

// value: what a file outside every source holds, which no read of the Library may ever say.
const secret = "kind: plugin\nsummary: 'the secret outside'\n";

afterEach(cleared);

function outside(): string {
    const at = join(short(), 'secret.yaml');
    writeFileSync(at, secret);
    return at;
}

const dev = "kind: machinefile\nsummary: 'Dev.'\n";

// value: the name an answer of the engine gives the folder it opened.
const nameIn = (said: string): string | undefined =>
    /"name":"(?<name>[^"]+)"/u.exec(said)?.groups?.name;

describe('shelved', () => {
    // invariant: a link inside a source is refused, never read: a file of the owner's folder, or of a folder he names,
    // that is a link to a file outside, or a second name of one, is said as a fault, and what it points at is never read.
    test.each([
        ['a link', symlinkSync],
        ['a second name', linkSync],
    ] as const)(
        'testALinkInsideASourceIsRefusedAndWhatItPointsAtIsNeverRead: %s',
        async (_how, make) => {
            // Given - the owner's folder and a folder he names, each holding a plugin and the file outside under that form
            const secretAt = outside();
            const { grounds } = await laidOut();
            const named = join(short(), 'named');
            for (const root of [grounds.project, named]) {
                lay(join(root, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
                make(secretAt, join(root, 'plugins/stolen.yaml'));
            }
            const beside = program(grounds).beside({ shelf: inProcess() });

            // When - each read of the Library is asked
            const told = [
                await asked(beside, 'library.validate', {}),
                await asked(beside, 'library.validate', { name: named }),
                await asked(beside, 'library.show', { name: 'stolen' }),
                await asked(beside, 'library.list', {}),
            ];

            // Then - no read says the secret, each validate refuses the source, and the file outside is as it was
            expect(told.map((one) => one.said.includes('secret outside'))).toStrictEqual([
                false,
                false,
                false,
                false,
            ]);
            expect([told[0]?.refused, told[1]?.refused]).toStrictEqual([true, true]);
            expect(readFileSync(secretAt, 'utf8')).toBe(secret);
        },
    );

    // invariant: a Machinefile of the Library is the one file of its entry under `machinefiles/`, read by its name: a
    // bare name is the owner's own, and a name the Library does not hold, or holds as another kind, is no Machinefile.
    test('testAMachinefileOfTheLibraryIsReadByItsName', async () => {
        // Given - a project whose Library holds a Machinefile `dev` and a plugin `lint`
        const { grounds } = await laidOut();
        lay(
            join(grounds.project, 'machinefiles/dev.yaml'),
            "kind: machinefile\nsummary: 'Mine.'\nplugins: [git]\n",
        );
        lay(join(grounds.project, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each name is read as a Machinefile
        const [raw, found] = await beside.library(context, 'dev');
        const others = [
            await beside.library(context, 'lint'),
            await beside.library(context, 'none'),
        ];

        // Then - dev is the owner's file, and the plugin and the name it does not hold are none
        expect([found, decoder.decode(raw).includes('plugins: [git]')]).toStrictEqual([true, true]);
        expect(others.map(([, held]) => held)).toStrictEqual([false, false]);
    });

    // invariant: a file of the owner is never written over: `library new` on a path that holds a file, a link or a
    // second name of a file outside is refused, and both are left byte for byte.
    test('testAFileOfYoursIsNeverWrittenOver', async () => {
        // Given - a project whose packs hold a file, a link to a file outside and a second name of it
        const secretAt = outside();
        const { grounds } = await laidOut();
        lay(join(grounds.project, 'packs/web.yaml'), 'kind: pack\n');
        symlinkSync(secretAt, join(grounds.project, 'packs/linked.yaml'));
        linkSync(secretAt, join(grounds.project, 'packs/named.yaml'));
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - a new pack is asked at each, then at a name that holds nothing
        const held = [];
        for (const name of ['web', 'linked', 'named']) {
            const told = await asked(beside, 'library.new', { kind: 'pack', name });
            held.push(told.refused);
        }
        const fresh = await asked(beside, 'library.new', { kind: 'pack', name: 'fresh' });

        // Then - each is refused, both files read as they were, and the fresh one is made
        expect(held).toStrictEqual([true, true, true]);
        expect(readFileSync(join(grounds.project, 'packs/web.yaml'), 'utf8')).toBe('kind: pack\n');
        expect(readFileSync(secretAt, 'utf8')).toBe(secret);
        expect(fresh).toStrictEqual({ refused: false, said: fresh.said });
    });

    // invariant: a copy, laid as git lays one under the folder of the copies, is read through the door like any
    // source: a link it holds, to a file outside, as a commit of a hostile repository checks one out, is refused and
    // what it points at is never read, by every call that reads the source and by the tree read.
    test('testALinkInsideAGitCopyIsRefusedAndWhatItPointsAtIsNeverRead', async () => {
        // Given - a copy of `acme` at the commit the record follows, whose plugin `stolen` is a link to a file outside
        const secretAt = outside();
        const { grounds } = await laidOut();
        const copy = join(grounds.data, 'sources/acme');
        lay(join(copy, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        symlinkSync(secretAt, join(copy, 'plugins/stolen.yaml'));
        gitIn(copy, 'init', '-q');
        gitIn(copy, 'add', '-A');
        gitIn(copy, 'commit', '-q', '-m', 'laid');
        const shelf = inProcess();
        await sources(shelf).follow(context, {
            address: 'https://github.com/acme/tools.git',
            commit: gitIn(copy, 'rev-parse', 'HEAD'),
            name: 'acme',
        });
        const beside = program(grounds).beside({ shelf });

        // When - each call that reads the source is asked, then the tree of the linked plugin is read
        const told = [
            await asked(beside, 'library.show', { name: '@acme/stolen' }),
            await asked(beside, 'library.list', { source: 'acme' }),
            await asked(beside, 'library.validate', { name: '@acme/lint' }),
        ];
        const tree = await beside.plugin(context, '@acme/stolen').catch(String);

        // Then - none says the secret, the link is never shown, the tree read names it, and the file is as it was
        expect(told.map((one) => one.said.includes('secret outside'))).toStrictEqual([
            false,
            false,
            false,
        ]);
        expect(told[0]?.refused).toBe(true);
        expect(tree).toContain('plugins/stolen.yaml');
        expect(String(tree)).not.toContain('secret outside');
        expect(readFileSync(secretAt, 'utf8')).toBe(secret);
    });

    // invariant: a plugin written as its own folder is read alike from a source of the owner and from the
    // store the program carries: its manifest is `plugins/<name>/plugin.yaml`, and a file it takes is read below that
    // folder by the path its manifest names, `files/`, `scripts/` or `bin/`.
    test('a plugin written as its own folder is read from a source and from the store alike, its manifest and its files', async () => {
        // Given - a project whose plugin `shell` is a folder, and a carried store whose plugin `tool` is one too
        const encoder = new TextEncoder();
        const { grounds } = await laidOut(
            new Map([
                ['plugins/tool/plugin.yaml', encoder.encode("kind: plugin\nsummary: 'Tool.'\n")],
                ['plugins/tool/scripts/install.sh', encoder.encode('echo tool\n')],
            ]),
        );
        lay(
            join(grounds.project, 'plugins/shell/plugin.yaml'),
            "kind: plugin\nsummary: 'Shell.'\n",
        );
        lay(join(grounds.project, 'plugins/shell/files/zshrc.zsh'), 'export A=1\n');
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each manifest is read by its name, then a file of each
        const [mine, mineFound] = await beside.plugin(context, 'shell');
        const [shipped, shippedFound] = await beside.plugin(context, '@spwn/tool');
        const files = [
            await beside.file(context, 'shell', 'files/zshrc.zsh'),
            await beside.file(context, '@spwn/tool', 'scripts/install.sh'),
        ];

        // Then - both manifests are found as written, and each file is its bytes
        expect([
            mineFound,
            decoder.decode(mine),
            shippedFound,
            decoder.decode(shipped),
        ]).toStrictEqual([
            true,
            "kind: plugin\nsummary: 'Shell.'\n",
            true,
            "kind: plugin\nsummary: 'Tool.'\n",
        ]);
        expect(
            files.map((one) => (one === undefined ? undefined : decoder.decode(one))),
        ).toStrictEqual(['export A=1\n', 'echo tool\n']);
    });

    // invariant: a real folder its own rights close is said unreadable, when it is opened and when it is listed, and it is
    // said missing only once it is gone.
    test('a folder whose rights were taken is said unreadable, and missing only once it is gone', async () => {
        // Given - one folder open, then both closed by their rights
        const { beside } = await judged();
        const [path, other] = [
            folderOf({ 'machinefiles/dev.yaml': dev }),
            folderOf({ 'machinefiles/dev.yaml': dev }, 'other'),
        ];
        await asked(beside, 'sources.open', { path });
        chmodSync(path, 0o000);
        chmodSync(other, 0o000);

        // When - both are read, then the open one is taken away
        const opened = await asked(beside, 'sources.open', { free: 'true', path: other });
        const listed = await asked(beside, 'library.list', {});
        chmodSync(path, 0o700);
        chmodSync(other, 0o700);
        rmSync(path, { recursive: true });
        const gone = await asked(beside, 'library.list', {});

        // Then - its rights are said while it stands, and that it is missing after
        expect(opened.said).toContain(
            `library.unreadable: ${other}: your own rights do not let you read ${other}`,
        );
        expect(listed.said).toContain(
            `library.unreadable: fleet: your own rights do not let you read ${path}`,
        );
        expect(gone.said).toContain(`library.unreadable: fleet: ${path} is not there`);
        expect(gone.said).not.toContain('rights');
    });

    // invariant: a folder below an open one, a file in it and the folder above it, each closed by its rights, are named as
    // what closes them, and never said gone.
    test('the one thing whose rights were taken is the one named', async () => {
        // Given - an open folder, and one whose folder above is closed
        const { beside } = await judged();
        const path = folderOf({ 'machinefiles/dev.yaml': dev });
        const above = folderOf({ 'below/machinefiles/dev.yaml': dev }, 'above');
        await asked(beside, 'sources.open', { path });
        const [folder, file] = [
            join(path, 'machinefiles'),
            join(path, 'machinefiles/dev.yaml'),
        ] as const;

        // When - each is closed in its turn
        chmodSync(file, 0o000);
        const shutFile = await asked(beside, 'library.list', {});
        chmodSync(file, 0o600);
        chmodSync(folder, 0o000);
        const shutFolder = await asked(beside, 'library.list', {});
        chmodSync(folder, 0o700);
        chmodSync(above, 0o000);
        const shutAbove = await asked(beside, 'sources.open', { path: join(above, 'below') });
        chmodSync(above, 0o700);

        // Then - each is named
        expect(shutFile.said).toContain(`your own rights do not let you read ${file}`);
        expect(shutFolder.said).toContain(`your own rights do not let you read ${folder}`);
        expect(shutAbove.said).toContain(`your own rights do not let you read ${above}`);
    });

    // invariant: a folder opened with no name to give is opened whatever it is called: under its own name without the
    // accents, `folder` when nothing of it can be kept, and the next number when that one is taken or kept by Spwn.
    test('a folder of any name opens when the next free name is asked', async () => {
        // Given - folders no source can be named after, and two of one name
        const { beside } = await judged();
        const names = ['spwn', 'yours', '2024', '日本', 'Été de Jean', 'Œuvre', 'tools', 'Tools '];

        // When - each is opened as a window opens one
        const opened: unknown[] = [];
        for (const [at, name] of names.entries()) {
            const path = folderOf({}, `${String(at)}/${name}`);
            const { said } = await asked(beside, 'sources.open', { free: 'true', path });
            opened.push(nameIn(said));
        }

        // Then - each has a name of its own
        expect(opened).toStrictEqual([
            'spwn-2',
            'yours-2',
            'folder',
            'folder-2',
            'ete-de-jean',
            'oeuvre',
            'tools',
            'tools-2',
        ]);
    });

    // invariant: a folder whose path the record could not hold is refused before it is kept, and the lists still answer.
    test.each(['a\tb', 'a\nb'])(
        'a folder named %j is refused, and nothing is kept',
        async (name) => {
            // Given - a folder of that name
            const { beside } = await judged();
            const path = folderOf({ 'machinefiles/dev.yaml': dev }, name);

            // When - it is opened, then the sources are listed
            const opened = await asked(beside, 'sources.open', { free: 'true', path });
            const listed = await asked(beside, 'sources.list', {});

            // Then - its name is what is refused, and no folder is open
            expect(opened).toStrictEqual({
                refused: true,
                said: `library.bad-name: ${JSON.stringify(path)}`,
            });
            expect(listed.said).toBe(JSON.stringify({ sources: [] }));
        },
    );

    // invariant: a second copy of a folder is told while a file of it calls it as the first, and only then.
    test('a second copy says which name its files still use', async () => {
        // Given - two copies whose Machinefile names a plugin of theirs as `@team/`, both opened
        const { beside } = await judged();
        const files = {
            'machinefiles/dev.yaml': `${dev}plugins: ['@team/lint']\n`,
            'plugins/lint.yaml': "kind: plugin\nsummary: 'Lint.'\n",
        };
        const [first, second] = [folderOf(files, 'team'), folderOf(files, 'team')];
        await asked(beside, 'sources.open', { free: 'true', path: first });
        await asked(beside, 'sources.open', { free: 'true', path: second });

        // When - the Library is listed, then again once the second copy uses its own name
        const before = await asked(beside, 'library.list', {});
        lay(join(second, 'machinefiles/dev.yaml'), `${dev}plugins: ['@team-2/lint']\n`);
        const after = await asked(beside, 'library.list', {});

        // Then - it is said once, of the second copy, then no more
        expect(before.said.match(/"source":"team-2"|"expects":"[^"]+"/gu)).toStrictEqual([
            '"source":"team-2"',
            '"expects":"team"',
        ]);
        expect(after.said).not.toContain('"expects"');
    });

    // invariant: a folder that is open already is said so, by the name it is open under, and never opened twice.
    test('a folder open already is refused as open when the next free name is asked', async () => {
        // Given - a folder open
        const { beside } = await judged();
        const path = folderOf({});
        await asked(beside, 'sources.open', { free: 'true', path });

        // When - it is opened again
        const again = await asked(beside, 'sources.open', { free: 'true', path });

        // Then - it is said open
        expect(again).toStrictEqual({
            refused: true,
            said: `library.taken: ${path} is open as fleet`,
        });
    });
});
