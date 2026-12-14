import type { Ran } from '../../../../../extension/machine.ts';

// value: what Bun's answers read of a machine of the world: the programs and packages on it, what its registry answers
// of a name, by that name, and the exit it reads its global packages with.
type Bunned = {
    readonly held: Set<string>;
    readonly registry: ReadonlyMap<string, string>;
    readonly listExit: number;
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
export function bunAnswers(state: Bunned, argv: readonly string[]): Ran {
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
