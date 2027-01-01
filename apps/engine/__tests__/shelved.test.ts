import { sources } from '@spwn/core/engine/engine';
import { program as command } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { chmodSync, linkSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { program } from '../program.ts';
import { fileOf, fleetOf, refusedBy, textAt, told as toldBy } from './support/fleet.ts';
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

// value: a file that gives plugins and a size, and one that takes them from it.
const above = fileOf(
    "image: '@spwn/ubuntu-24.04'\nplugins:\n    - '@spwn/node'\n    - '@spwn/bun'\nsize: { cpus: 2, memory: 4G }\n",
);
const below = fileOf("extends: '@fleet/base'\n");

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

    test.each([
        [
            'it is being edited',
            (at: string) => {
                writeFileSync(at, `${above}plugins: [`);
            },
        ],
        [
            'it holds a key nobody owns',
            (at: string) => {
                writeFileSync(at, `${above}plugin: x\n`);
            },
        ],
        [
            'its group may write it',
            (at: string) => {
                chmodSync(at, 0o664);
            },
        ],
        [
            'it is away',
            (at: string) => {
                renameSync(at, `${at}.away`);
            },
        ],
    ])(
        'a parent that cannot be read is named and hides nothing it gives: %s',
        async (_how, broken) => {
            // Given - a file that takes its plugins and its size from a parent nobody can read
            const { fleet, root } = await fleetOf({
                'machinefiles/base.yaml': above,
                'machinefiles/web.yaml': below,
            });
            broken(join(root, 'machinefiles/base.yaml'));

            // When - a plugin and a size are asked of it, with and without a copy of its own
            const said = [];
            for (const change of [
                { add: ['@spwn/git'] },
                { cpus: '4' },
                { add: ['@spwn/git'], own: 'true' },
            ]) {
                said.push(
                    await refusedBy(fleet, 'library.change', { name: '@fleet/web', ...change }),
                );
            }
            await fleet.forget();

            // Then - each is refused with the name of the parent, and the file is as it was
            const named: unknown = expect.stringContaining('@fleet/base');
            const code: unknown = expect.stringMatching(/^library\.(?:inherited|value-refused)$/u);
            const refused = { code, says: named };
            expect(said).toMatchObject([refused, refused, refused]);
            expect(textAt(root, 'machinefiles/web.yaml')).toBe(below);
        },
        20_000,
    );

    test('two parents that disagree are both named, and nothing is written over them', async () => {
        // Given - a file of two parents that give two images, and one of them plugins
        const own = fileOf("extends: ['@fleet/one', '@fleet/two']\n");
        const { fleet, root } = await fleetOf({
            'machinefiles/one.yaml': above,
            'machinefiles/two.yaml': fileOf("image: '@spwn/macos'\n"),
            'machinefiles/web.yaml': own,
        });

        // When - a plugin is asked, then the image itself
        const plugin = await refusedBy(fleet, 'library.change', {
            add: ['@spwn/git'],
            name: '@fleet/web',
        });
        const image = await refusedBy(fleet, 'library.change', {
            image: '@spwn/ubuntu-24.04',
            name: '@fleet/web',
        });
        await fleet.forget();

        // Then - the plugin is refused with both parents named, whichever key is asked
        const both: unknown = expect.stringMatching(/one.*two|two.*one/u);
        expect(plugin).toMatchObject({
            code: 'library.inherited',
            says: both,
        });
        expect(image).toMatchObject({ code: 'library.value-refused', says: both });
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(own);
    }, 20_000);

    test('a change of parent asked with more is refused, with the two commands to run in turn', async () => {
        // Given - a file of one parent, and another parent
        const { fleet, root } = await fleetOf({
            'machinefiles/base.yaml': above,
            'machinefiles/other.yaml': fileOf("plugins:\n    - '@spwn/git'\n"),
            'machinefiles/web.yaml': below,
        });

        // When - the parent is changed with a plugin, a drop, a size and a copy, then alone
        const change = { extends: '@fleet/other', name: '@fleet/web' };
        const said = [];
        for (const more of [
            { add: ['@spwn/node'] },
            { drop: ['@spwn/node'] },
            { cpus: '4' },
            { own: 'true' },
        ]) {
            said.push(await refusedBy(fleet, 'library.change', { ...change, ...more }));
        }
        const kept = textAt(root, 'machinefiles/web.yaml');
        const alone = await toldBy(fleet, 'library.change', change);
        await fleet.forget();

        // Then - each names the parent first, then the rest, and the parent alone is one line
        const first = `${command} library change @fleet/web`;
        const parent = `try \`${first} --extends @fleet/other\``;
        const hand = 'or edit the file by hand';
        const code = 'library.value-refused';
        expect(said).toMatchObject([
            { code, repair: `${parent} first, then \`${first} --add @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --drop @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --cpus 4\`, ${hand}` },
            { code, repair: `${parent} alone, ${hand}` },
        ]);
        expect(kept).toBe(below);
        expect(alone).toMatchObject({ lines: [{ is: "extends: '@fleet/other'", line: 3 }] });
    }, 20_000);

    test('a change of parent never moves what the machine may ask, or its protection, either way', async () => {
        // Given - a parent that gives both, one that gives neither, and a file of each
        const { fleet, root } = await fleetOf({
            'machinefiles/boss.yaml': fileOf(
                "image: '@spwn/ubuntu-24.04'\nspwn: { scopes: ['machines:manage'] }\nprotected: true\n",
            ),
            'machinefiles/plain.yaml': fileOf("image: '@spwn/ubuntu-24.04'\n"),
            'machinefiles/safe.yaml': fileOf("extends: '@fleet/boss'\n"),
            'machinefiles/web.yaml': fileOf("extends: '@fleet/plain'\n"),
        });

        // When - each takes the other parent
        const said = [
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/boss',
                name: '@fleet/web',
            }),
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/plain',
                name: '@fleet/safe',
            }),
        ];
        await fleet.forget();

        // Then - both are refused with the two files named, and neither is written
        const both: unknown = expect.stringMatching(
            /@fleet\/boss.*@fleet\/plain|@fleet\/plain.*@fleet\/boss/u,
        );
        expect(said).toMatchObject([
            { code: 'library.value-refused', says: both },
            { code: 'library.value-refused', says: both },
        ]);
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(fileOf("extends: '@fleet/plain'\n"));
        expect(textAt(root, 'machinefiles/safe.yaml')).toBe(fileOf("extends: '@fleet/boss'\n"));
    }, 20_000);

    test.each(['nothing: 1\n', "plugins: ['@fleet/gone']\n", "packs: ['@fleet/gone']\n"])(
        'a file that already holds a fault is repaired first, so it hides no refused value: %s',
        async (fault) => {
            // Given - a file with one fault
            const own = fileOf(`image: '@spwn/macos'\nsize: { cpus: 2, memory: 4G }\n${fault}`);
            const { fleet, root } = await fleetOf({ 'machinefiles/dev.yaml': own });

            // When - a disk no Mac takes is asked
            const said = await refusedBy(fleet, 'library.change', {
                disk: '64G',
                name: '@fleet/dev',
            });
            await fleet.forget();

            // Then - it is refused in words that name what to repair, and nothing is written
            const named: unknown = expect.stringMatching(/nothing|gone/u);
            expect(said).toMatchObject({
                code: 'library.value-refused',
                says: named,
            });
            expect(textAt(root, 'machinefiles/dev.yaml')).toBe(own);
        },
        20_000,
    );
});
