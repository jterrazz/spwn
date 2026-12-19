import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { aptAnswers } from './apt.adapter.ts';
import { batchAnswers } from './batch.adapter.ts';
import { archiveRead, cask, folder } from './bench.ts';
import { bunAnswers } from './bun.adapter.ts';
import { homeAnswers } from './home.adapter.ts';
import type { Home } from './home.adapter.ts';
import { masAnswers } from './mas.adapter.ts';
import { miseAnswers, pkgAnswers } from './mise.adapter.ts';
import { indexAnswers, uvAnswers, versionOf } from './uv.adapter.ts';

// value: what a manager of the world answers of a name it is asked for: the one package of that very name, at a
// version, as apt and Homebrew print it; a cask whose token ends in `-installer` is shipped as an installer package.
const managed: readonly (readonly [RegExp, (name: string) => string])[] = [
    [
        /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<name>\S+)$/u,
        (name) => `Package: ${name}\nVersion: 1.0\n`,
    ],
    [
        /^brew info --cask --json=v2 (?<name>\S+)$/u,
        (name) => cask(name, name, name.endsWith('-installer')),
    ],
    [
        /^brew info --formula --json=v2 (?<name>\S+)$/u,
        (name) =>
            `{"formulae":[{"name":"${name}","full_name":"${name}","versions":{"stable":"1.0"}}],"casks":[]}\n`,
    ],
];

// value: what the machine answers, by its system, of every other command a plan asks as the user: a Mac holds the zsh
// and the fonts macOS ships.
const said: ReadonlyMap<string, ReadonlyMap<string, Ran>> = new Map([
    [
        'linux',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Linux\n' }],
            [archiveRead.made, { exit: 0, output: `${folder}\n` }],
            [archiveRead.room, { exit: 0, output: '' }],
            [archiveRead.update, { exit: 0, output: '' }],
            [archiveRead.removed, { exit: 0, output: '' }],
            ['apt-get update -qq', { exit: 0, output: '' }],
        ]),
    ],
    [
        'macos',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Darwin\n' }],
            ['brew list --cask', { exit: 0, output: '' }],
            ['brew list --formula', { exit: 0, output: '' }],
            ['test -x /opt/homebrew/bin/brew', { exit: 0, output: '' }],
            ['test -e /opt/homebrew/bin/brew', { exit: 0, output: '' }],
            ['test -e /bin/zsh', { exit: 0, output: '' }],
            ['test -e /System/Library/Fonts', { exit: 0, output: '' }],
        ]),
    ],
    [
        'bare macos',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Darwin\n' }],
            ['/usr/bin/id -un', { exit: 0, output: 'admin\n' }],
        ]),
    ],
]);

// value: what an address of the world serves: a script that says which installer it is.
export function served(address: string): string {
    return `echo the installer served at ${address}\n`;
}

// value: the address Homebrew's installer is served at, for a plugin of the proofs that installs it on a Mac.
export const brewInstaller = 'https://brew.example/install.sh';

// value: the addresses the makers of Bun and of mise serve their install scripts at, as the store's `@spwn/bun` and
// `@spwn/mise` name them.
export const bunInstaller = 'https://bun.sh/install';
export const miseInstaller = 'https://mise.run';

// value: the folder of the store's plugins.
const storeFolder = join(import.meta.dir, '../../../../../../store/plugins');

// value: the value at a key of a document of keys, none for anything else.
function field(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null
        ? new Map<string, unknown>(Object.entries(value)).get(key)
        : undefined;
}

// value: the store's written script of Bun, which fetches the script its maker serves and runs it with its switch that
// leaves the shell's startup files alone.
function bunWritten(): string {
    const parsed: unknown = Bun.YAML.parse(readFileSync(join(storeFolder, 'bun.yaml'), 'utf8'));
    const scripts = field(field(field(parsed, 'app'), 'install'), 'script');
    const run = field(Array.isArray(scripts) ? scripts.at(0) : undefined, 'run');
    return typeof run === 'string' ? run : '';
}

// value: the line a machine of the world ran once the store's written script of Bun was handed to `sh`.
export const bunPlaced = `/bin/sh -c ${bunWritten()}`;

// value: the program each installer of the world puts on the machine once it ran, by the script it served.
const installers = new Map([
    [served(brewInstaller), 'brew'],
    [served(miseInstaller), 'mise'],
]);

// value: the program a script puts on the machine, by its served bytes or the address of Bun's maker it fetches.
function installedBy(body: string): string | undefined {
    return installers.get(body) ?? (body.includes(`${bunInstaller} `) ? 'bun' : undefined);
}

// value: the words a step that is no admin step is confined by on a Mac of the proofs, before its own.
const confined = '/usr/bin/sandbox-exec';

// value: the systems of the world: a fresh Ubuntu, a fresh Mac whose Homebrew holds nothing, and a Mac with no
// Homebrew at all.
export type System = 'bare macos' | 'linux' | 'macos';

// value: the state a machine of the world holds: the programs and packages on it, what Bun's registry answers of a
// name, by that name, where it answers otherwise than the one package of that very name at 1.0.0, the version apt's
// archive holds a name at where it is not 1.0, the commands that fail, by their first words, the names apt and
// Homebrew no longer hold, which fail a read of several names whole, the exit Bun reads its
// global packages with, and whether it is a Mac that had no Homebrew.
type Held = {
    readonly held: Set<string>;
    readonly registry: Map<string, string>;
    readonly archive: Map<string, string>;
    readonly fails: Set<string>;
    readonly unknown: ReadonlySet<string>;
    readonly listExit: number;
    readonly bare: boolean;
    readonly homeFiles: Home;
    readonly packages: ReadonlySet<string>;
};

// value: what a script answers: fetched from an address, the installer it serves; run by `/bin/sh` or `/bin/bash`, it
// ends well, and the store's written script of Bun puts Bun on the machine.
function scriptAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'curl' && args.length === 7 && args[3] === '=https' && args[5] === '=https') {
        return { exit: 0, output: served(args[6] ?? '') };
    }
    if (
        (program === '/bin/sh' || program === '/bin/bash') &&
        args[0] === '-c' &&
        args.length === 2
    ) {
        const installer = installedBy(args[1] ?? '');
        if (installer !== undefined) {
            state.held.add(installer);
        }
        return { exit: 0, output: '' };
    }
    return undefined;
}

// value: what Homebrew answers on a Mac that had none: no program `brew` until its installer ran; then the casks and
// formulae it holds, each put there by an install, and every other question as the managers of the world answer it.
function brewAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const brewed = argv[0] === 'env' ? argv.slice(3) : argv;
    if (state.bare && /^test -[ex] \/opt\/homebrew\/bin\/brew$/u.test(brewed.join(' '))) {
        return { exit: state.held.has('brew') ? 0 : 1, output: '' };
    }
    if (!state.bare || brewed[0] !== 'brew') {
        return undefined;
    }
    if (!state.held.has('brew')) {
        return { exit: 127, output: '' };
    }
    const [, verb, kind = '', name = ''] = brewed;
    const of = `${kind.slice('--'.length)}:`;
    if (verb === 'list') {
        const listed = [...state.held].filter((one) => one.startsWith(of));
        return { exit: 0, output: listed.map((one) => one.slice(of.length)).join('\n') };
    }
    if (['install', 'upgrade'].includes(String(verb))) {
        state.held.add(`${of}${name}`);
        return { exit: 0, output: '' };
    }
    return undefined;
}

// value: what the machine answers of a path asked as the user and read only, a file or a folder (`test -e`, `test -d`,
// `test -x`): there when the state holds it as `path:<path>`.
function pathAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, flag, path] = argv;
    return program === 'test' && ['-d', '-e', '-x'].includes(flag ?? '') && path !== undefined
        ? { exit: state.held.has(`path:${path}`) ? 0 : 1, output: '' }
        : undefined;
}

// value: what the shell named from the root answers of a path written from the home, read under `$HOME`, there when
// the state holds it as `path:~/<path>`; and of a command the user's PATH finds (`command -v`), there when it holds it
// as `command:<name>`.
function shellAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , asked] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || asked === undefined) {
        return undefined;
    }
    const held = /^test -[dex] "\$HOME\/\$1"$/u.test(line)
        ? `path:~/${asked}`
        : line === 'command -v "$1"'
          ? `command:${asked}`
          : undefined;
    return held === undefined ? undefined : { exit: state.held.has(held) ? 0 : 1, output: '' };
}

// value: what a manager of the world answers of the words given, none for words no manager is asked.
function managerAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    return (
        batchAnswers(state, argv) ??
        versionOf(state.held, argv) ??
        (argv[0] === 'bun' ? bunAnswers(state, argv) : undefined) ??
        brewAnswers(state, argv) ??
        aptAnswers(state, argv) ??
        indexAnswers(argv) ??
        uvAnswers(state.held, argv) ??
        miseAnswers(state.held, argv) ??
        masAnswers(state.held, argv) ??
        pkgAnswers(state.held, state.packages, argv)
    );
}

// value: what a manager, a program or a script of the world answers of the words given, none for words no one owns.
function actedOn(state: Held, argv: readonly string[]): Ran | undefined {
    return (
        managerAnswers(state, argv) ??
        homeAnswers(state.homeFiles, state.held, argv) ??
        scriptAnswers(state, argv) ??
        pathAnswers(state, argv) ??
        shellAnswers(state, argv)
    );
}

function answered(state: Held, told: ReadonlyMap<string, Ran>, argv: readonly string[]): Ran {
    const line = argv.join(' ');
    if ([...state.fails].some((first) => line.startsWith(first))) {
        return { exit: 100, output: '' };
    }
    const fixed = told.get(line);
    if (fixed !== undefined) {
        return fixed;
    }
    if (argv[0] === confined) {
        return answered(state, told, argv.slice(3));
    }
    const acted = actedOn(state, argv);
    if (acted !== undefined) {
        return acted;
    }
    for (const [asked, answer] of managed) {
        const name = asked.exec(line)?.groups?.name;
        if (name !== undefined) {
            return { exit: 0, output: answer(name) };
        }
    }
    return { exit: 127, output: '' };
}

// value: a machine of the world of the proofs, a fresh Ubuntu or a fresh Mac whose Homebrew holds nothing: apt and
// Homebrew hold one package of every name asked, at a version (apt at 1.0 unless `archive` says otherwise), and it
// holds none installed (`dpkg-query` knows none, `brew list` lists none). It holds no Bun until the script the
// maker of Bun serves ran on it; then Bun's registry holds one package of every name asked, at 1.0.0, unless `registry`
// says otherwise. What a step installs is on it after, unless `fails` names its first words. The installer packages
// its network serves are `packages`, each by its address. Every command no plan asks answers as a
// program the machine lacks.
export class World extends Machine {
    readonly registry = new Map<string, string>();
    readonly archive = new Map<string, string>();
    readonly fails = new Set<string>();
    readonly unknown = new Set<string>();
    readonly held = new Set<string>();
    readonly packages = new Set<string>();
    listExit = 0;
    readonly homeFiles: Home = new Map();
    readonly bare: boolean;

    constructor(name: string, of: Extension, os: System) {
        super(name, of);
        this.bare = os === 'bare macos';
        const told = said.get(os) ?? new Map<string, Ran>();
        Object.defineProperty(this, 'run', {
            value: async (...given: Parameters<Machine['run']>): Promise<Ran> => {
                const [, ...command] = given;
                this.ran.push(command.join(' '));
                return await Promise.resolve(answered(this, told, command));
            },
        });
    }
}
