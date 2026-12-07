import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Machine as Handle, Ran } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { archiveRead, cask, folder } from './bench.ts';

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
        ]),
    ],
]);

// value: the address Bun's own installer is served at, which the store's `@spwn/bun` fetches.
export const bunInstaller = 'https://bun.sh/install';

// value: what an address of the world serves: a script that says which installer it is.
export function served(address: string): string {
    return `echo the installer served at ${address}\n`;
}

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the state a machine of the world holds: the programs and packages on it, and what Bun's registry answers of
// a name, by that name, where it answers otherwise than the one package of that very name at 1.0.0.
type Held = {
    readonly held: Set<string>;
    readonly registry: Map<string, string>;
};

// value: what Bun answers, once it is on the machine: its registry's one package of the name asked, and an install
// at a version, which puts the package on the machine. With no Bun, a shell finds no program `bun`.
function bunAnswers(state: Held, argv: readonly string[]): Ran {
    if (!state.held.has('bun')) {
        return { exit: 127, output: 'bun: command not found\n' };
    }
    const [, verb, ...rest] = argv;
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

// value: what apt and dpkg answer of the packages the machine holds: an install at a version puts the package on it,
// and dpkg-query answers a version of each package it holds alone.
function aptAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'apt-get' && args[0] === 'install') {
        for (const one of args.slice(3)) {
            state.held.add(`apt:${one.split('=')[0] ?? one}`);
        }
        return { exit: 0, output: '' };
    }
    if (program === 'dpkg-query' && args[0] === '--show' && args[1] === format) {
        const name = args[2] ?? '';
        return state.held.has(`apt:${name}`)
            ? { exit: 0, output: '1.0\n' }
            : { exit: 1, output: '' };
    }
    return undefined;
}

// value: what a script answers: fetched from an address, the installer it serves; run, it ends well, and Bun's own
// installer puts Bun on the machine.
function scriptAnswers(state: Held, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    if (program === 'curl' && args.length === 5 && args[3] === '=https') {
        return { exit: 0, output: served(args[4] ?? '') };
    }
    if (program === 'sh' && args[0] === '-c' && args.length === 2) {
        if (args[1] === served(bunInstaller)) {
            state.held.add('bun');
        }
        return { exit: 0, output: '' };
    }
    return undefined;
}

function answered(state: Held, told: ReadonlyMap<string, Ran>, argv: readonly string[]): Ran {
    const line = argv.join(' ');
    const fixed = told.get(line);
    if (fixed !== undefined) {
        return fixed;
    }
    if (argv[0] === 'bun') {
        return bunAnswers(state, argv);
    }
    const acted = aptAnswers(state, argv) ?? scriptAnswers(state, argv);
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
// Homebrew hold one package of every name asked, at a version, and it holds none installed (`dpkg-query` knows none,
// `brew list` lists none). It holds no Bun until Bun's own installer ran on it; then Bun's registry holds one package
// of every name asked, at 1.0.0, unless `registry` says otherwise. What a step installs is on it after. Every command
// no plan asks answers as a program the machine lacks.
export class World extends Machine {
    readonly registry = new Map<string, string>();
    readonly held = new Set<string>();

    constructor(name: string, of: Extension, os: 'linux' | 'macos') {
        super(name, of);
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
