import { settled } from '@spwn/test/double';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { spoken } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { bind } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { importOf } from '../../../contract/plugins.ts';
import { lookup } from '../../../internal/application/held.ts';
import { allOf } from '../../../internal/application/managed.ts';
import { toSortOf } from '../../../internal/domain/drafted.ts';
import { providers } from '../../../internal/domain/providers/registry.ts';
import {
    asks,
    failingOnce,
    home,
    imported,
    mac,
    machineOver,
    tree,
    ubuntu,
    ubuntuWithMise,
} from './__setup__/imported.ts';

async function batchReads(): Promise<void> {
    let reading = 0;
    let peak = 0;
    await allOf(background(), {
        plugins: async () =>
            await Promise.resolve(Array.from({ length: 40 }, (_, at) => String(at))),
        pack: async () => {
            await Promise.resolve();
            return;
        },
        plugin: async () => {
            reading += 1;
            peak = Math.max(peak, reading);
            await Promise.resolve();
            reading -= 1;
            return [undefined, false, '', ''];
        },
    });
    expect(peak).toBe(8);
}

describe('imported', () => {
    afterEach(settled);

    test('a failed formula inventory cannot turn a Mac into a partial import', async () => {
        // Given - Homebrew answered the first listing but cannot list its formulae
        const at = home();
        const before = tree(at);
        const dev = mac(at).answer('', 2, 'brew', 'list', '--formula');

        // Then - refuse the draft instead of skipping its formulae
        const [exit, , refusal] = await imported(dev, '~/spwn-import');
        expect(exit).not.toBe(0);
        expect(refusal).toContain('plugins.dump-unread');
        expect(tree(at)).toStrictEqual(before);
    });

    test('the Library reads overlap within a bounded batch', batchReads);

    // invariant: the words a manager is asked what it holds by are these and no others: each one reads, as the user,
    // and writes no file (`--file=-` is Homebrew's output). A provider given a `dump` is listed here before it ships.
    test('each manager that says what it holds is asked by reading words alone', () => {
        // Given - the registry of the managers this build compiles

        // When - the words of each dump are read
        const said = Object.fromEntries(
            [...providers.values()]
                .filter((one) => one.dump !== undefined)
                .map((one) => [one.key, spoken(one.dump?.asks ?? []).argv.join(' ')]),
        );

        // Then - they are the reading words of each, and a script and an installer package say nothing
        expect(said).toStrictEqual(asks);
    });

    test('a Mac is read as a draft of the plugins the Library knows and a list of what it lacks, and nothing else is written or run', async () => {
        // Given - a Mac that holds formulae, casks and a package of Bun, and a home with files of the owner
        const at = home();
        const before = tree(at);
        const dev = mac(at);

        // When - it is imported into a folder of the home
        const [exit, answered, refused] = await imported(dev, '~/spwn-import');

        // Then - the answer names what was read, the draft lists the plugins known once and no plumbing, the rest is to sort
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(answered).toStrictEqual({
            absent: ['mas', 'uv', 'mise'],
            files: ['~/spwn-import/machinefile.yaml', '~/spwn-import/to-sort.yaml'],
            folder: '~/spwn-import',
            machine: 'dev',
            managers: ['brew', 'cask', 'bun'],
            plugins: [
                { brought: false, manager: 'brew', packages: ['ripgrep'], plugin: '@fleet/rg' },
                { brought: false, manager: 'cask', packages: ['ghostty'], plugin: '@spwn/ghostty' },
                { brought: true, manager: 'brew', packages: ['mise'], plugin: '@spwn/mise' },
            ],
            unsorted: [
                { manager: 'brew', package: 'ffmpeg' },
                { manager: 'cask', package: 'brave-browser' },
                { manager: 'cask', package: 'font-jetbrains-mono' },
                { manager: 'bun', package: 'typescript', version: '5.9.3' },
            ],
        });
        expect(tree(at)).toStrictEqual({
            ...before,
            'spwn-import/machinefile.yaml':
                "# A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.\nplugins:\n    - '@fleet/rg'\n    - '@spwn/ghostty'\n",
            'spwn-import/to-sort.yaml':
                '- { brew: ffmpeg }\n- { cask: brave-browser }\n- { cask: font-jetbrains-mono }\n- { bun: typescript } # 5.9.3\n',
        });
        expect(dev.ran).toStrictEqual([
            'uname -s',
            'brew list --cask',
            'brew list --formula',
            asks.brew,
            'brew list --cask',
            asks.cask,
            'mas version',
            'bun --version',
            asks.bun,
            'uv --version',
            'mise --version',
        ]);
    });

    test('an Ubuntu is read by apt and uv, a plugin known only when its manager holds every name it asks', async () => {
        // Given - an Ubuntu whose apt holds `tool` and not `tool-data`, and whose uv lists `ruff-lsp`
        const at = home();
        const dev = ubuntu(at);

        // When - it is imported by an absolute path below the home
        const [exit, answered] = await imported(dev, join(at, 'drafts', 'ubuntu'));

        // Then - ripgrep and ruff are known, ruff by both managers and listed once; `tool` stays to sort
        expect(exit).toBe(0);
        expect(answered).toMatchObject({
            absent: ['bun', 'mise'],
            folder: '~/drafts/ubuntu',
            managers: ['apt', 'uv'],
        });
        expect(tree(join(at, 'drafts'))).toStrictEqual({
            'ubuntu/machinefile.yaml':
                "# A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.\nplugins:\n    - '@spwn/ripgrep'\n    - '@spwn/ruff'\n",
            'ubuntu/to-sort.yaml': '- { apt: htop }\n- { apt: tool }\n',
        });
    });

    test('mise is read by what it lists: a tool once at each version it holds, one it holds at none left out, one the Library asks known', async () => {
        // Given - an Ubuntu whose mise lists node held at 22 and not at 24, python held twice, go held at none, a tool of npm
        const at = home();
        const dev = ubuntuWithMise(at);

        // When - it is imported
        const [exit, answered, refused] = await imported(dev, '~/spwn-import');

        // Then - node is the plugin that asks it; python, which only an unread plugin asks, and the tool of npm are to sort with their versions; go is nowhere
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(answered).toStrictEqual({
            absent: ['bun'],
            files: ['~/spwn-import/machinefile.yaml', '~/spwn-import/to-sort.yaml'],
            folder: '~/spwn-import',
            machine: 'dev',
            managers: ['apt', 'uv', 'mise'],
            plugins: [
                { brought: false, manager: 'mise', packages: ['node'], plugin: '@spwn/node' },
                { brought: false, manager: 'apt', packages: ['ripgrep'], plugin: '@spwn/ripgrep' },
                { brought: false, manager: 'apt', packages: ['ruff'], plugin: '@spwn/ruff' },
                { brought: false, manager: 'uv', packages: ['ruff_lsp'], plugin: '@spwn/ruff' },
            ],
            unsorted: [
                { manager: 'apt', package: 'htop' },
                { manager: 'apt', package: 'tool' },
                { manager: 'mise', package: 'npm:prettier', version: '3.4.2' },
                { manager: 'mise', package: 'python', version: '3.12.8, 3.13.1' },
            ],
        });
        expect(tree(join(at, 'spwn-import'))).toStrictEqual({
            'machinefile.yaml':
                "# A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.\nplugins:\n    - '@spwn/node'\n    - '@spwn/ripgrep'\n    - '@spwn/ruff'\n",
            'to-sort.yaml':
                '- { apt: htop }\n- { apt: tool }\n- { mise: "npm:prettier" } # 3.4.2\n- { mise: python } # 3.12.8, 3.13.1\n',
        });
        expect(dev.ran.slice(-2)).toStrictEqual(['mise --version', asks.mise]);
    });

    test('a manager the machine holds that does not say what it holds refuses the import, and nothing is written', async () => {
        // Given - a Mac whose Homebrew fails to list its casks
        const at = home();
        const before = tree(at);
        const dev = mac(at).answer('Error: cask\n', 1, ...asks.cask.split(' '));

        // When - it is imported
        const [exit, answered, refused] = await imported(dev, '~/spwn-import');

        // Then - refused by the manager and its words, and the home is as it was
        expect(exit).not.toBe(0);
        expect(answered).toBeUndefined();
        expect(refused).toContain('plugins.dump-unread');
        expect(refused).toContain(`cask: /usr/bin/${asks.cask} (exit 1)`);
        expect(tree(at)).toStrictEqual(before);
    });

    test.each<readonly [string, string]>([
        ['a path outside the home', '/tmp/elsewhere'],
        ['the home itself', '~/'],
        ['a path that climbs', '~/drafts/../../elsewhere'],
        ['a path of the project', 'drafts'],
    ])(
        '%s is no folder of a draft: refused before the machine is asked anything',
        async (_what, folder) => {
            // Given - a Mac and a home
            const at = home();
            const before = tree(at);
            const dev = mac(at);

            // When - it is imported there
            const [exit, , refused] = await imported(dev, folder);

            // Then - refused, nothing run on the machine, nothing written
            expect(exit).not.toBe(0);
            expect(refused).toContain('plugins.draft-outside');
            expect(dev.ran).toStrictEqual([]);
            expect(tree(at)).toStrictEqual(before);
        },
    );

    test('a brick handed no home writes no draft anywhere', async () => {
        // Given - a Mac read through a brick composed with no home and no door
        const dev = mac(undefined);

        // When - it is imported
        const [exit, , refused] = await imported(dev, '~/spwn-import');

        // Then - refused before the machine is asked anything
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.draft-outside');
        expect(dev.ran).toStrictEqual([]);
    });

    test('a folder the door cannot make, a file of the owner on its way, fails the import and leaves the home as it was', async () => {
        // Given - a home whose `Brewfile` is a file, and a Mac
        const at = home();
        const before = tree(at);

        // When - it is imported into a folder below that file
        const [exit, , refused] = await imported(mac(at), '~/Brewfile/draft');

        // Then - failed as a draft that could not be written, and nothing of the home moved
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.draft-unwritten');
        expect(tree(at)).toStrictEqual(before);
    });

    test('a Library whose plugins cannot be listed fails the import, and nothing is written', async () => {
        // Given - a Mac read through a brick whose Library refuses to list its plugins
        const at = home();
        const before = tree(at);
        const dev = machineOver(at, false)
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('', 127, 'brew', 'list', '--cask')
            .answer('absent\n', 0, ...lookup('brew'));

        // When - it is imported
        const [exit, , refused] = await imported(dev, '~/spwn-import');

        // Then - failed as a Library unread, and the home is as it was
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.library-unread');
        expect(tree(at)).toStrictEqual(before);
    });

    test('a folder that already holds a draft keeps it byte for byte', async () => {
        // Given - a folder where the owner edited the list to sort of an earlier import
        const at = home();
        mkdirSync(join(at, 'spwn-import'));
        writeFileSync(join(at, 'spwn-import', 'to-sort.yaml'), '- { cask: kept }\n');
        const before = tree(at);

        // When - a Mac is imported into it again
        const [exit, , refused] = await imported(mac(at), '~/spwn-import');

        // Then - refused, and neither file is written
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.draft-there');
        expect(tree(at)).toStrictEqual(before);
    });

    test('a second file that cannot be written takes the first back, and the same import then succeeds', async () => {
        // Given - a door that fails once, at the list to sort
        const at = home();
        const before = tree(at);
        const dev = mac(at, failingOnce('to-sort.yaml'));

        // When - it is imported twice
        const [failed, , refused] = await imported(dev, '~/spwn-import');
        const left = tree(at);
        const [exit, answered, again] = await imported(dev, '~/spwn-import');

        // Then - the failure left the home as it was, and the retry writes both and names what it leaves out
        expect([failed === 0, refused.includes('plugins.draft-unwritten'), left]).toStrictEqual([
            false,
            true,
            before,
        ]);
        expect([exit, again]).toStrictEqual([0, '']);
        const written = tree(join(at, 'spwn-import'));
        expect(Object.keys(written).toSorted()).toStrictEqual(['machinefile.yaml', 'to-sort.yaml']);
        expect(answered).toMatchObject({
            absent: ['mas', 'uv', 'mise'],
            unsorted: [
                { package: 'ffmpeg' },
                { package: 'brave-browser' },
                { package: 'font-jetbrains-mono' },
                { package: 'typescript' },
            ],
        });
    });

    test('a kept list to sort past the bytes read to know a file is there is a draft there all the same', async () => {
        // Given - a folder where the owner kept a list to sort of 2 KiB
        const at = home();
        mkdirSync(join(at, 'spwn-import'));
        writeFileSync(join(at, 'spwn-import', 'to-sort.yaml'), '- { cask: kept }\n'.repeat(128));
        const before = tree(at);

        // When - a Mac is imported into it again
        const [exit, , refused] = await imported(mac(at), '~/spwn-import');

        // Then - refused as a draft there, and neither file is written
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.draft-there');
        expect(tree(at)).toStrictEqual(before);
    });

    // invariant: a name a parser of YAML reads bare as a number, a boolean or null is written quoted in the list to
    // sort, so a line the owner keeps names the package and not a value; every other plain name stays bare.
    test('a name that reads as a number, a boolean or null is written quoted in the list to sort', () => {
        // Given - packages named as numbers, booleans and null, beside plain names
        const names = [
            '2048',
            '1.5',
            '1e5',
            'yes',
            'No',
            'y',
            'true',
            'off',
            'null',
            'htop',
            'node@24',
            'yes-no',
        ];

        // When - they are written as the list to sort
        const written = toSortOf(names.map((name) => ({ manager: 'brew', name })));

        // Then - the typed ones are quoted, the plain ones bare
        expect(written).toBe(
            [
                '- { brew: "2048" }',
                '- { brew: "1.5" }',
                '- { brew: "1e5" }',
                '- { brew: "yes" }',
                '- { brew: "No" }',
                '- { brew: "y" }',
                '- { brew: "true" }',
                '- { brew: "off" }',
                '- { brew: "null" }',
                '- { brew: htop }',
                '- { brew: node@24 }',
                '- { brew: yes-no }',
                '',
            ].join('\n'),
        );
    });

    // invariant: the folder of an import is a path of the Mac that answers, so the command line names it from the
    // folder it is typed in: `.`, `./imp` and `~/imp` alike reach the call whole (E2E-FIX-A #2, the guest pass).
    test('the folder of an import is a path, placed from the folder it is typed in', importFolder);
});

function importFolder(): void {
    const meta = bind(importOf, async () => {
        await Promise.resolve();
        throw new Error('never asked');
    }).meta();

    const { folder } = meta.declared;

    expect([folder?.path, meta.here !== undefined]).toStrictEqual([true, true]);
}
