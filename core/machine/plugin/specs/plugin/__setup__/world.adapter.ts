import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Machine as Handle, Ran } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { aptAnswers } from './apt.adapter.ts';
import { archiveRead, cask, folder } from './bench.ts';
import { homeAnswers } from './home.adapter.ts';
import type { Home } from './home.adapter.ts';
import { indexAnswers, uvAnswers, versionOf } from './uv.adapter.ts';

// value: what a manager of the world answers of a name it is asked for: the one package of that very name, at a
// version, as apt and Homebrew print it.
const managed: readonly (readonly [RegExp, (name: string) => string])[] = [
    [
        /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<name>\S+)$/u,
        (name) => `Package: ${name}\nVersion: 1.0\n`,
    ],
    [/^brew info --cask --json=v2 (?<name>\S+)$/u, (name) => cask(name)],
    [
        /^brew info --formula --json=v2 (?<name>\S+)$/u,
        (name) =>
            `{"formulae":[{"name":"${name}","full_name":"${name}","versions":{"stable":"1.0"}}],"casks":[]}\n`,
    ],
];

// value: what the machine answers, by its system, of every other command a plan asks as the user.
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
        ]),
    ],
    ['bare macos', new Map<string, Ran>([['uname -s', { exit: 0, output: 'Darwin\n' }]])],
]);

// value: the words by which the store's `@spwn/bun` writes Bun where the user's PATH finds it, once its pinned archive
// passed its sum (plan amendment 205): a script that holds them puts Bun on the machine of the world.
export const bunPlaced = '"$HOME/.bun/bin/bun"';

// value: what an address of the world serves: a script that says which installer it is.
export function served(address: string): string {
    return `echo the installer served at ${address}\n`;
}

// value: the address Homebrew's installer is served at, for a plugin of the proofs that installs it on a Mac.
export const brewInstaller = 'https://brew.example/install.sh';

// value: the program each installer of the world puts on the machine once it ran, by the script it served.
const installers = new Map([[served(brewInstaller), 'brew']]);

// value: the program a script puts on the machine, by its served bytes or by the words that place Bun.
function installedBy(body: string): string | undefined {
    return installers.get(body) ?? (body.includes(bunPlaced) ? 'bun' : undefined);
}

// value: the words a step that is no admin step is confined by on a Mac of the proofs, before its own.
const confined = '/usr/bin/sandbox-exec';

// value: the systems of the world: a fresh Ubuntu, a fresh Mac whose Homebrew holds nothing, and a Mac with no
// Homebrew at all.
export type System = 'bare macos' | 'linux' | 'macos';

// value: the state a machine of the world holds: the programs and packages on it, what Bun's registry answers of a
// name, by that name, where it answers otherwise than the one package of that very name at 1.0.0, the version apt's
// archive holds a name at where it is not 1.0, the commands that fail, by their first words, the exit Bun reads its
// global packages with, and whether it is a Mac that had no Homebrew.
type Held = {
    readonly held: Set<string>;
    readonly registry: Map<string, string>;
    readonly archive: Map<string, string>;
    readonly fails: Set<string>;
    readonly listExit: number;
    readonly bare: boolean;
    readonly homeFiles: Home;
};

// value: what `bun pm ls -g` prints of the global packages given, as Bun 1.4.4 printed it on a bench (2026-12-07):
// the folder they are kept in and their count, then each `name@version` after the branch of a tree.
function bunList(packages: readonly string[]): string {
    const head = `/home/admin/.bun/install/global node_modules (${String(packages.length)} installed)\n`;
    return `${head}${packages.map((one, at) => `${at === packages.length - 1 ? '└──' : '├──'} ${one}\n`).join('')}`;
}

// value: what Bun answers, once it is on the machine: its registry's one package of the name asked, an install at a
// version, which puts the package on the machine, and the list of its global packages, read with the exit the state
// gives. With no Bun, a shell finds no program `bun`.
function bunAnswers(state: Held, argv: readonly string[]): Ran {
    if (!state.held.has('bun')) {
        return { exit: 127, output: 'bun: command not found\n' };
    }
    const [, verb, ...rest] = argv;
    if (verb === 'pm' && rest.join(' ') === 'ls -g') {
        const listed = [...state.held].filter((one) => one.startsWith('bun:'));
        return {
            exit: state.listExit,
            output: bunList(listed.map((one) => one.slice('bun:'.length))),
        };
    }
    if (verb === 'pm' && rest[0] === 'view' && rest[2] === '--json' && rest[1] !== undefined) {
        const name = rest[1];
        return {
            exit: 0,
            output: state.registry.get(name) ?? `{"name":"${name}","version":"1.0.0"}\n`,
        };
    }
    if (verb === 'add' && rest[0] === '-g' && rest[1] !== undefined) {
        state.held.add(`bun:${rest[1]}`);
        return { exit: 0, output: '' };
    }
    return { exit: 1, output: '' };
}

// value: what a script answers: fetched from an address, the installer it serves; run by `/bin/sh` or `/bin/bash`, it
// ends well, and the store's pinned archive of Bun puts Bun on the machine.
function scriptAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'curl' && args.length === 5 && args[3] === '=https') {
        return { exit: 0, output: served(args[4] ?? '') };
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
    if (state.bare && brewed.join(' ') === 'test -x /opt/homebrew/bin/brew') {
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

// value: what a manager, a program or a script of the world answers of the words given, none for words no one owns.
function actedOn(state: Held, argv: readonly string[]): Ran | undefined {
    return (
        versionOf(state.held, argv) ??
        (argv[0] === 'bun' ? bunAnswers(state, argv) : undefined) ??
        brewAnswers(state, argv) ??
        aptAnswers(state, argv) ??
        indexAnswers(argv) ??
        homeAnswers(state.homeFiles, state.held.has('jq'), argv) ??
        uvAnswers(state.held, argv) ??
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
// holds none installed (`dpkg-query` knows none, `brew list` lists none). It holds no Bun until the store's pinned
// archive of Bun ran on it; then Bun's registry holds one package of every name asked, at 1.0.0, unless `registry`
// says otherwise. What a step installs is on it after, unless `fails` names its first words. Every command no plan
// asks answers as a program the machine lacks.
export class World extends Machine {
    readonly registry = new Map<string, string>();
    readonly archive = new Map<string, string>();
    readonly fails = new Set<string>();
    readonly held = new Set<string>();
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

function words(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: root in a guest of the world, as `sudo -n` over the machine's own run gives it: each admin step of the plan
// authorized runs on the machine, and a command that is none of them, word for word, is refused.
export async function rootOf(_context: Context, machine: Handle): Promise<RootPort> {
    return await Promise.resolve({
        authorize: async (_asked, admin) =>
            await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async (context, command) => {
                    const line = words(command);
                    if (!admin.some((step) => words(step.command) === line)) {
                        throw new Error(`no step of the plan runs ${line} as root`);
                    }
                    const ran = await machine.run(
                        context,
                        command.program,
                        ...(command.args ?? []),
                    );
                    return { errors: '', exit: ran.exit, output: ran.output };
                },
            }),
    });
}
