import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { translated } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { aptAnswers } from './apt.adapter.ts';
import { batchAnswers, probesIn, stable } from './batch.adapter.ts';
import { archiveRead, cask } from './bench.ts';
import { bunAnswers, heard } from './bun.adapter.ts';
import { Copies, poured } from './copies.adapter.ts';
import { homeAnswers } from './home.adapter.ts';
import type { Home } from './home.adapter.ts';
import { masAnswers } from './mas.adapter.ts';
import { miseAnswers, pkgAnswers } from './mise.adapter.ts';
import { pathAnswers, shellAnswers, terminalAnswers } from './sh.adapter.ts';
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
            `{"formulae":[{"name":"${name}","full_name":"${name}","versions":{"stable":"${stable(name)}"}}],"casks":[]}\n`,
    ],
];

// value: what the machine answers, by its system, of every other command a plan asks as the user: a Mac holds the zsh
// and the fonts macOS ships.
const said: ReadonlyMap<string, ReadonlyMap<string, Ran>> = new Map([
    [
        'linux',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Linux\n' }],
            [archiveRead.update, { exit: 0, output: archiveRead.current }],
            [archiveRead.anew, { exit: 0, output: archiveRead.current }],
            ['apt-get update -qq', { exit: 0, output: '' }],
            ['/bin/sh -c test -e "$1" sh /usr/bin/curl', { exit: 0, output: '' }],
        ]),
    ],
    [
        'macos',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Darwin\n' }],
            ['brew list --cask', { exit: 0, output: '' }],
            ['brew list --formula', { exit: 0, output: '' }],
            ['test -x /opt/homebrew/bin/brew', { exit: 0, output: '' }],
            ['/bin/sh -c test -e "$1" sh /opt/homebrew/bin/brew', { exit: 0, output: '' }],
            ['/bin/sh -c test -e "$1" sh /bin/zsh', { exit: 0, output: '' }],
            ['/bin/sh -c test -e "$1" sh /System/Library/Fonts', { exit: 0, output: '' }],
        ]),
    ],
    [
        'bare macos',
        new Map<string, Ran>([
            ['uname -s', { exit: 0, output: 'Darwin\n' }],
            ['/usr/bin/id -un', { exit: 0, output: 'admin\n' }],
            ['/bin/sh -c test -e "$1" sh /System/Library/Fonts', { exit: 0, output: '' }],
        ]),
    ],
]);

// value: what an address of the world serves: a script that says which installer it is.
export function served(address: string): string {
    return `echo the installer served at ${address}\n`;
}

// value: the address Homebrew's installer is served at, for a plugin of the proofs that installs it on a Mac.
export const brewInstaller = 'https://brew.example/install.sh';

// value: the addresses of the install scripts of Bun and mise, as the store's `@spwn/bun` and `@spwn/mise` name them.
export const bunInstaller = 'https://bun.sh/install';
export const miseInstaller = 'https://mise.run';

// value: the line a machine of the world ran once the store's written script of Bun was handed to `sh`.
const store = join(import.meta.dir, '../../../../../../../store/machines');
export const bunPlaced = `/bin/sh -c ${readFileSync(join(store, 'plugins/bun/scripts/install.sh'), 'utf8')}`;

// value: the program each installer of the world puts on the machine once it ran, by the script it served.
const installers = new Map([
    [served(brewInstaller), 'brew'],
    [served(miseInstaller), 'mise'],
]);

// value: the program each written script of the store puts on the machine, by the address of its maker it fetches.
const written = [
    [`${bunInstaller} `, 'bun'],
    ['https://astral.sh/uv/install.sh ', 'uv'],
] as const;

// value: the program a script puts on the machine, by its served bytes or the address of a maker it fetches.
function installedBy(body: string): string | undefined {
    return installers.get(body) ?? written.find(([address]) => body.includes(address))?.[1];
}

// value: the words a step that is no admin step is confined by on a Mac of the proofs, before its own.
const confined = '/usr/bin/sandbox-exec';

// value: the systems of the world: a fresh Ubuntu, a fresh Mac whose Homebrew holds nothing, and a Mac with no
// Homebrew at all. The Ubuntu is the image of the store, which holds curl and not unzip.
export type System = 'bare macos' | 'linux' | 'macos';

// value: the state a machine of the world holds: the programs and packages on it, what Bun's registry answers of a
// name, by that name, where it answers otherwise than the one package of that very name at 1.0.0, the version apt's
// archive holds a name at where it is not 1.0, the commands that fail, by their first words, the names apt and
// Homebrew no longer hold, which fail a read of several names whole, the exit Bun reads its
// global packages with, whether it is a Mac that had no Homebrew, and its system.
type Held = {
    readonly scripts: Map<string, () => Ran>;
    readonly held: Set<string>;
    readonly registry: Map<string, string>;
    readonly archive: Map<string, string>;
    readonly fails: Set<string>;
    readonly unknown: ReadonlySet<string>;
    readonly listExit: number;
    readonly bare: boolean;
    readonly os: System;
    readonly homeFiles: Home;
    readonly packages: ReadonlySet<string>;
};

function runInstaller(state: Held, body: string): Ran {
    const run = state.scripts.get(body);
    if (run !== undefined) {
        return run();
    }
    const installer = installedBy(body);
    if (installer !== undefined) {
        state.held.add(installer);
    }
    return { exit: 0, output: '' };
}

// value: the address a fetch of a script reads on its input; none for any other command.
function fetchedAt([program, ...args]: readonly string[]): string | undefined {
    return program === 'curl' && args[3] === '=https' && args[5] === '=https'
        ? /^url = "(?<at>.*)"$/u.exec(args.at(-1) ?? '')?.groups?.at
        : undefined;
}

// value: what a script answers: fetched from an address, the installer it serves; run by `/bin/sh` or `/bin/bash`, it
// ends well, and the store's written script of Bun puts Bun on the machine.
function scriptAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    const from = fetchedAt(argv);
    if (from !== undefined) {
        return { exit: 0, output: served(from) };
    }
    if (
        (program === '/bin/sh' || program === '/bin/bash') &&
        args[0] === '-c' &&
        args.length === 2
    ) {
        return runInstaller(state, args[1] ?? '');
    }
    return undefined;
}

function brewAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const brewed = argv[0] === 'env' ? argv.slice(3) : argv;
    if (
        state.bare &&
        /^(?:test -x|\/bin\/sh -c test -e "\$1" sh) \/opt\/homebrew\/bin\/brew$/u.test(
            argv.join(' '),
        )
    ) {
        return { exit: state.held.has('brew') ? 0 : 1, output: '' };
    }
    if (!state.bare || brewed[0] !== 'brew') {
        return undefined;
    }
    if (!state.held.has('brew')) {
        return { exit: 127, output: '' };
    }
    return listedOrInstalled(state, brewed);
}

function listedOrInstalled(state: Held, brewed: readonly string[]): Ran | undefined {
    const [, verb, kind = '', name = ''] = brewed;
    const of = `${kind.slice('--'.length)}:`;
    if (verb === 'list') {
        const listed = [...state.held].filter((one) => one.startsWith(of));
        return { exit: 0, output: listed.map((one) => one.slice(of.length)).join('\n') };
    }
    if (verb === 'uses' || kind === '--dry-run') {
        return { exit: 0, output: '' };
    }
    if (['install', 'upgrade'].includes(String(verb))) {
        if (verb === 'install' && state.held.has(`${of}${name}`)) {
            return { exit: 0, output: '' };
        }
        state.held.add(`${of}${name}`);
        return poured(kind.slice(2), name, String(verb));
    }
    return undefined;
}

// value: what a manager of the world answers of the words given, none for words no manager is asked.
function managerAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    return (
        batchAnswers(state, argv) ??
        versionOf(state.held, argv) ??
        bunAnswers(state, argv) ??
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
        terminalAnswers(state.held, argv) ??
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
    const probes = probesIn(argv);
    if (probes !== undefined) {
        const exits = probes.map((words) => `${String(answered(state, told, words).exit)}\n`);
        return { exit: 0, output: exits.join('') };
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

// value: the machine answers package probes from the same state its managers change.
export class World extends Machine {
    readonly scripts = new Map<string, () => Ran>();
    readonly registry = new Map<string, string>();
    readonly archive = new Map<string, string>();
    readonly fails = new Set<string>();
    readonly unknown = new Set<string>();
    readonly held = new Copies();
    readonly packages = new Set<string>();
    listExit = 0;
    readonly homeFiles: Home = new Map();
    readonly bare: boolean;
    readonly os: System;
    // value: whether its programs speak French.
    french = false;

    constructor(name: string, of: Extension, os: System) {
        super(name, of);
        this.bare = os === 'bare macos';
        this.os = os;
        const told = said.get(os) ?? new Map<string, Ran>();
        Object.defineProperty(this, 'run', {
            configurable: true,
            value: async (_context: unknown, ...words: readonly string[]): Promise<Ran> => {
                const { argv, english } = heard(words);
                this.ran.push(argv.join(' '));
                const ran =
                    this.held.receipt(argv) ??
                    this.held.versions(argv) ??
                    answered(this, told, argv);
                return await Promise.resolve(this.french && !english ? translated(ran) : ran);
            },
        });
    }
}
