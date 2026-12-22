import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Files } from '../../../../../../engine/system/contract/files.ts';
import { compose } from '../../../../composition.ts';
import { escalates, Shelf } from '../../__setup__/bench.ts';
import { homeless } from '../../__setup__/home.adapter.ts';
import { readers } from '../../__setup__/store.ts';

// value: the Library of the proofs: two plugins that ask Homebrew for the same formula, a cask, a manager a plan
// brings by itself, a tool apt and uv both install, one apt installs by two names, one that asks mise for a tool, and
// one whose file cannot be read, since it asks mise for a tool with a version, which a Library file never names.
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
        '@fleet/python',
        "kind: plugin\nsummary: 'Python, pinned.'\napp:\n    install:\n        mise: python@3.13\n",
    ],
    ['@spwn/node', "kind: plugin\nsummary: 'Node.'\napp:\n    install:\n        mise: node\n"],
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
export const asks = {
    apt: 'apt-mark showmanual',
    brew: `${brewDump} --formula`,
    bun: 'bun pm ls -g',
    cask: `${brewDump} --cask`,
    mas: 'mas list',
    mise: 'mise -C / ls --json',
    uv: 'uv tool list',
} as const;

// value: a home of the proofs, a real folder removed at the end, holding the files of an owner: his shell's file and
// a Brewfile of his own.
export function home(): string {
    const made = mkdtempSync(join(tmpdir(), 'import-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    writeFileSync(join(made, '.zshrc'), 'export EDITOR=zed\n');
    writeFileSync(join(made, 'Brewfile'), 'brew "his-own"\n');
    return made;
}

// value: every file below a folder, by its path from it, with its bytes.
export function tree(root: string, below = ''): Readonly<Record<string, string>> {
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

// value: the door of a home whose write of one file fails the first time it is asked.
export function failingOnce(file: string): (root: string) => Promise<Files> {
    let full = true;
    return async (root) => {
        const door = await filesAt(root);
        const write = door.write.bind(door);
        Object.defineProperty(door, 'write', {
            configurable: true,
            value: async (...given: Parameters<Files['write']>) => {
                if (full && given[1].endsWith(file)) {
                    full = false;
                    throw new Error('disk full');
                }
                await write(...given);
            },
        });
        return door;
    };
}

// value: a machine of the proofs named dev, read through the brick composed over the Library of the proofs and a home.
export function machineOver(
    at: string | undefined,
    listed = true,
    open: (root: string) => Promise<Files> = filesAt,
): Machine {
    const part = compose({
        escalates,
        ...readers({ beside: library, store: false }),
        ...(listed
            ? {}
            : {
                  plugins: async () => await Promise.reject(new Error('the Library is closed')),
              }),
        home: at === undefined ? undefined : { open, path: at },
        shelf: new Shelf(),
    });
    return homeless(newMachine('dev', part));
}

// value: a Mac whose Homebrew holds three formulae asked for and three casks, whose Bun holds one package, and which
// holds neither uv nor mise.
export function mac(at: string | undefined, open?: (root: string) => Promise<Files>): Machine {
    return machineOver(at, true, open)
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
export function ubuntu(at: string | undefined): Machine {
    return machineOver(at)
        .answer('Linux\n', 0, 'uname', '-s')
        .answer('apt 2.8.3 (arm64)\n', 0, 'apt-get', '--version')
        .answer('htop\nripgrep\nruff\ntool\n', 0, 'apt-mark', 'showmanual')
        .answer('uv 0.9.0\n', 0, 'uv', '--version')
        .answer('ruff-lsp v0.0.62\n- ruff-lsp\n', 0, 'uv', 'tool', 'list');
}

// value: one version of a tool as `mise ls --json` prints it, with the file that asks for it when one does.
function listedAt(tool: string, version: string, installed: boolean, asked?: string): object {
    return {
        active: asked !== undefined,
        install_path: `/home/dev/.local/share/mise/installs/${tool.replace(':', '-')}/${version}`,
        installed,
        ...(asked === undefined
            ? {}
            : {
                  requested_version: asked,
                  source: { path: '/home/dev/.config/mise/config.toml', type: 'mise.toml' },
              }),
        version,
    };
}

// value: what mise lists on the Ubuntu of the proofs: a tool the Library asks, held at one version and listed
// at one more it does not hold; a tool held at two versions; a tool asked and held at none; a tool of a backend.
const miseListed = {
    go: [listedAt('go', '1.27.3', false, '1.27')],
    node: [listedAt('node', '22.24.0', true, '22'), listedAt('node', '24.22.2', false)],
    'npm:prettier': [listedAt('npm:prettier', '3.4.2', true, 'latest')],
    python: [listedAt('python', '3.12.8', true), listedAt('python', '3.13.1', true, '3.13')],
};

// value: the Ubuntu of the proofs that holds mise beside apt and uv.
export function ubuntuWithMise(at: string | undefined): Machine {
    return ubuntu(at)
        .answer('2026.12.5 linux-arm64 (2026-12-10)\n', 0, 'mise', '--version')
        .answer(`${JSON.stringify(miseListed, undefined, 2)}\n`, 0, ...asks.mise.split(' '));
}

export async function imported(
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
