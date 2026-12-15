import { settled } from '@spwn/test/double';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { compose } from '../../../composition.ts';
import { providers } from '../../../internal/domain/providers/registry.ts';
import { escalates, Shelf } from '../__setup__/bench.ts';
import { homeless } from '../__setup__/home.adapter.ts';
import { readers } from '../__setup__/store.ts';

// value: the Library of the proofs: two plugins that ask Homebrew for the same formula, a cask, a manager a plan
// brings by itself, a tool apt and uv both install, and one apt installs by two names.
const library: ReadonlyMap<string, string> = new Map([
    [
        '@fleet/rg',
        "kind: plugin\nsummary: 'ripgrep, his.'\napp:\n    install:\n        brew: ripgrep\n",
    ],
    [
        '@spwn/ripgrep',
        "kind: plugin\nsummary: 'ripgrep.'\napp:\n    install:\n        brew: ripgrep\n        apt: [ripgrep]\n",
    ],
    [
        '@spwn/ghostty',
        "kind: plugin\nsummary: 'A terminal.'\napp:\n    install:\n        cask: ghostty\n",
    ],
    [
        '@spwn/mise',
        "kind: plugin\nsummary: 'mise.'\napp:\n    install:\n        brew: mise\nmanager:\n    keys: [mise]\n",
    ],
    [
        '@spwn/ruff',
        "kind: plugin\nsummary: 'A linter.'\napp:\n    install:\n        uv: ruff_lsp\n        apt: [ruff]\n",
    ],
    [
        '@spwn/tool',
        "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool, tool-data]\n",
    ],
]);

// value: the words each manager is asked what it holds by, the only ones an import runs beside its `detect`.
const brewDump = 'env HOMEBREW_NO_AUTO_UPDATE=1 brew bundle dump --file=-';
const asks = {
    apt: 'apt-mark showmanual',
    brew: `${brewDump} --formula`,
    bun: 'bun pm ls -g',
    cask: `${brewDump} --cask`,
    mise: 'mise -C / ls --json',
    uv: 'uv tool list',
} as const;

// value: a home of the proofs, a real folder removed at the end, holding the files of an owner: his shell's file and
// a Brewfile of his own.
function home(): string {
    const made = mkdtempSync(join(tmpdir(), 'import-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    writeFileSync(join(made, '.zshrc'), 'export EDITOR=zed\n');
    writeFileSync(join(made, 'Brewfile'), 'brew "his-own"\n');
    return made;
}

// value: every file below a folder, by its path from it, with its bytes.
function tree(root: string, below = ''): Readonly<Record<string, string>> {
    const held: Record<string, string> = {};
    for (const entry of readdirSync(join(root, below), { withFileTypes: true })) {
        const path = below === '' ? entry.name : `${below}/${entry.name}`;
        if (entry.isDirectory()) {
            Object.assign(held, tree(root, path));
        } else {
            held[path] = readFileSync(join(root, path), 'utf8');
        }
    }
    return held;
}

// value: a machine of the proofs named dev, read through the brick composed over the Library of the proofs and a home.
function machineOver(at: string | undefined, listed = true): Machine {
    const part = compose({
        escalates,
        ...readers({ beside: library, store: false }),
        ...(listed
            ? {}
            : {
                  plugins: async () => await Promise.reject(new Error('the Library is closed')),
              }),
        home: at === undefined ? undefined : { open: filesAt, path: at },
        shelf: new Shelf(),
    });
    return homeless(newMachine('dev', part));
}

// value: a Mac whose Homebrew holds three formulae asked for and three casks, whose Bun holds one package, and which
// holds neither uv nor mise.
function mac(at: string | undefined): Machine {
    return machineOver(at)
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('ffmpeg\nmise\nopenssl@3\nripgrep\n', 0, 'brew', 'list', '--formula')
        .answer('brave-browser\nghostty\n', 0, 'brew', 'list', '--cask')
        .answer(
            'tap "homebrew/core"\n# Play, record, convert audio and video\nbrew "ffmpeg"\nbrew "mise"\n# Search tool like grep\nbrew "ripgrep", link: false\n',
            0,
            ...asks.brew.split(' '),
        )
        .answer(
            'cask "brave-browser"\ncask "ghostty"\ncask "font-jetbrains-mono"\n',
            0,
            ...asks.cask.split(' '),
        )
        .answer('1.4.5\n', 0, 'bun', '--version')
        .answer(
            '/Users/dev/.bun/install/global node_modules (2)\n└── typescript@5.9.3\n',
            0,
            'bun',
            'pm',
            'ls',
            '-g',
        );
}

// value: an Ubuntu whose apt holds four packages asked for, and whose uv holds one tool.
function ubuntu(at: string | undefined): Machine {
    return machineOver(at)
        .answer('Linux\n', 0, 'uname', '-s')
        .answer('apt 2.8.3 (arm64)\n', 0, 'apt-get', '--version')
        .answer('htop\nripgrep\nruff\ntool\n', 0, 'apt-mark', 'showmanual')
        .answer('uv 0.9.0\n', 0, 'uv', '--version')
        .answer('ruff-lsp v0.0.62\n- ruff-lsp\n', 0, 'uv', 'tool', 'list');
}

async function imported(
    machine: Machine,
    folder: string,
): Promise<readonly [exit: number, answered: unknown, refused: string]> {
    const [exit, answered, refused] = await machine.command(
        'plugins',
        'import',
        '--on',
        'dev',
        folder,
    );
    return [exit, answered.trim() === '' ? undefined : JSON.parse(answered), refused];
}

describe('imported', () => {
    afterEach(settled);

    // invariant: the words a manager is asked what it holds by are these and no others: each one reads, as the user,
    // and writes no file (`--file=-` is Homebrew's output). A provider given a `dump` is listed here before it ships.
    test('each manager that says what it holds is asked by reading words alone', () => {
        // Given - the registry of the managers this build compiles

        // When - the words of each dump are read
        const said = Object.fromEntries(
            [...providers.values()]
                .filter((one) => one.dump !== undefined)
                .map((one) => [one.key, one.dump?.asks.join(' ')]),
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
            absent: ['uv', 'mise'],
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
                "kind: machinefile\nsummary: 'A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.'\nplugins:\n    - '@fleet/rg'\n    - '@spwn/ghostty'\n",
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
                "kind: machinefile\nsummary: 'A draft, read from one machine as it is: the plugins of the Library its managers hold. Cross out what should not stay, then extend your own files with it.'\nplugins:\n    - '@spwn/ripgrep'\n    - '@spwn/ruff'\n",
            'ubuntu/to-sort.yaml': '- { apt: htop }\n- { apt: tool }\n',
        });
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
        expect(refused).toContain(`cask: ${asks.cask} (exit 1)`);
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
            .answer('', 1, 'brew', 'list', '--cask');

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
});
