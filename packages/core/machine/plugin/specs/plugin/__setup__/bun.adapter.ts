import { spoken } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import type { Ran } from '../../../../../extension/machine.ts';

// value: what Bun's answers read of a machine of the world: the programs and packages on it, what its registry answers
// of a name, by that name, and the exit it reads its global packages with.
type Bunned = {
    readonly held: Set<string>;
    readonly registry: ReadonlyMap<string, string>;
    readonly listExit: number;
};

// value: the command of Bun that Spwn's step runs in a shell which then puts or takes back the links of its commands, in
// the place of that shell's words, whatever confines it.
function bunWords(argv: readonly string[]): readonly string[] {
    const at = argv.length - 5;
    const [shell, , body = '', , asked = ''] = argv.slice(Math.max(at, 0));
    const verb = /^bun (?<verb>add|remove) -g "\$1" \|\| exit \$\?$/mu.exec(body)?.groups?.verb;
    return shell === '/bin/sh' && verb !== undefined
        ? [...argv.slice(0, at), 'bun', verb, '-g', asked]
        : argv;
}

// value: the words a machine of the world answers, in the language they are asked in.
export function heard(words: readonly string[]): ReturnType<typeof spoken> {
    const { argv, english } = spoken(words);
    return { argv: bunWords(argv), english };
}

// value: what Spwn's look at the links of Bun's commands prints: a name another file has (`taken:<name>`), and a package
// whose commands have no link (`bun-unlinked:<name>`).
function linksOf(held: ReadonlySet<string>, words: readonly string[]): Ran {
    const at = words.indexOf('--');
    const taken = words.slice(0, at).filter((name) => held.has(`taken:${name}`));
    const missing = words.slice(at + 1).filter((name) => held.has(`bun-unlinked:${name}`));
    const lines = [
        ...taken.map((one) => `taken ${one}\n`),
        ...missing.map((one) => `missing ${one}\n`),
    ];
    return { exit: 0, output: lines.join('') };
}

// value: what `bun pm ls -g` prints of the global packages given, as Bun 1.4.4 printed it on a bench (2026-12-07):
// the folder they are kept in and their count, then each `name@version` after the branch of a tree.
function bunList(packages: readonly string[]): string {
    const head = `/home/admin/.bun/install/global node_modules (${String(packages.length)} installed)\n`;
    return `${head}${packages.map((one, at) => `${at === packages.length - 1 ? '└──' : '├──'} ${one}\n`).join('')}`;
}

function listed(held: ReadonlySet<string>): readonly string[] {
    return [...held].filter((one) => one.startsWith('bun:')).map((one) => one.slice(4));
}

// value: what Spwn's two reads of Bun's folders answer, as Bun 1.5.0 does in a real Ubuntu: the list with the lock and
// the `package.json` beside it, unless the machine is marked without one (`bun-no-lock`, with which Bun lists nothing,
// and `bun-no-file`) or with one that
// asks for a package more (`bun-asks:<name>`); and the commands named that something else holds (`bun-command:<name>`).
function folders(state: Bunned, body: string, named: readonly string[]): Ran {
    const { held } = state;
    if (body.includes('echo "missing $p"')) {
        return linksOf(held, named);
    }
    if (body.includes('taken/')) {
        const taken = named.slice(1).filter((one) => held.has(`bun-command:${one}`));
        const shut = held.has('bun-closed') ? ['closed//usr/local/bin\n'] : [];
        const loose = held.has('bun-unlinked') ? ['unlinked\n'] : [];
        return {
            exit: 0,
            output: [...shut, ...loose, ...taken.map((one) => `taken/${one}\n`)].join(''),
        };
    }
    const there = listed(held);
    const packages = held.has('bun-no-lock') ? [] : there;
    const more = [...held].filter((one) => one.startsWith('bun-asks:')).map((one) => one.slice(9));
    const asked = [...there.map((one) => one.slice(0, one.lastIndexOf('@'))), ...more];
    const file = JSON.stringify({
        dependencies: Object.fromEntries(asked.map((one) => [one, '*'])),
    });
    const parts = [
        bunList(packages),
        packages.length === 0 || held.has('bun-no-lock') ? '' : '==lock==\n',
        there.length === 0 ? '' : '==kept==\n',
        asked.length === 0 || held.has('bun-no-file') ? '' : `==file==\n${file}\n`,
    ];
    return { exit: state.listExit, output: parts.join('') };
}

// value: what `bun add -g` and `bun remove -g` do to a name: a version in the place of another, nothing to a package held
// at that version, and exit 0 for a package it lacks.
function changing({ held }: Bunned, verb: string, asked: string): Ran {
    const name = asked.replace(/(?<=.)@[^@/]*$/u, '');
    const key = `bun:${asked}`;
    if (verb === 'remove' || !held.has(key)) {
        for (const one of [...held].filter((each) => each.startsWith(`bun:${name}@`))) {
            held.delete(one);
        }
    }
    if (verb === 'add' && !held.has(key)) {
        held.add(key);
    }
    return { exit: 0, output: '' };
}

// value: what Bun answers, once it is on the machine: its registry's one package of the name asked, an install at a
// version, a removal, and the list of its global packages, read with the exit the state gives. With no Bun, a shell
// finds no program `bun`.
export function bunAnswers(state: Bunned, argv: readonly string[]): Ran | undefined {
    const [program, , body = '', first, ...named] = argv;
    const linking = program === '/bin/sh' && body.startsWith('p=$1\n');
    const shell = (program === '/bin/sh' && first === 'bun') || linking;
    if (program !== 'bun' && !shell) {
        return undefined;
    }
    if (!state.held.has('bun')) {
        return { exit: 127, output: 'bun: command not found\n' };
    }
    if (linking) {
        state.held.delete(`bun-unlinked:${argv.at(-1) ?? ''}`);
        return { exit: 0, output: '' };
    }
    if (shell) {
        return folders(state, body, named);
    }
    return worded(state, argv.join(' '));
}

// value: what the words of Bun itself answer.
function worded(state: Bunned, line: string): Ran {
    const viewed = /^bun pm view (?<name>@?[^@\s]+)\S* --json$/u.exec(line)?.groups?.name;
    if (viewed !== undefined) {
        if (state.held.has('bun-offline')) {
            const errors = 'ConnectionRefused: could not send the request to the registry\n';
            return { errors, exit: 1, output: '' };
        }
        const plain = `{"name":"${viewed}","version":"1.0.0"}\n`;
        return { exit: 0, output: state.registry.get(viewed) ?? plain };
    }
    const asked = /^bun (?<verb>add|remove) -g (?<name>\S+)$/u.exec(line)?.groups;
    return asked === undefined
        ? { exit: 1, output: '' }
        : changing(state, asked.verb ?? '', asked.name ?? '');
}
