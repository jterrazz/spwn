import type { Ran } from '../../../../../extension/machine.ts';

// value: what a machine's shell reads of its state: what it holds, and its system, `bare macos` a Mac with no Homebrew.
type State = { readonly held: ReadonlySet<string>; readonly os: string };

// value: what the machine answers of a path asked as the user and read only, a file or a folder (`test -e`, `test -d`,
// `test -x`): there when the state holds it as `path:<path>`.
export function pathAnswers(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, path] = argv;
    return program === 'test' && ['-d', '-e', '-x'].includes(flag ?? '') && path !== undefined
        ? { exit: state.held.has(`path:${path}`) ? 0 : 1, output: '' }
        : undefined;
}

// value: the manager each system of the world has as it is made: Ubuntu's apt, and the Homebrew of a Mac that has one.
const native = new Map([
    ['linux', 'apt-get'],
    ['macos', 'brew'],
]);

// value: whether the user's PATH finds a command: one the state holds as `command:<name>`, a manager it holds by its
// name, or the one its system has.
function finds({ held, os }: State, name: string): boolean {
    return held.has(`command:${name}`) || held.has(name) || native.get(os) === name;
}

// value: the status a shell ends `command -v` with for a command it does not find: 127 for dash, the `/bin/sh` of an
// Ubuntu, and 1 for the bash of a Mac (read on ubuntu:24.04 and on macOS 27, 2026-12-22).
function unfound(os: string): number {
    return os === 'linux' ? 127 : 1;
}

// value: what the shell named from the root answers of a path written from the home, read under `$HOME`, there when
// the state holds it as `path:~/<path>`; and of a command (`command -v`), by the status of its own shell, or by the
// word a run prints of one that is not found.
export function shellAnswers(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , asked] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || asked === undefined) {
        return undefined;
    }
    if (/^test -[dex] "\$HOME\/\$1"$/u.test(line)) {
        return { exit: state.held.has(`path:~/${asked}`) ? 0 : 1, output: '' };
    }
    const found = finds(state, asked);
    if (line === 'command -v "$1"') {
        return { exit: found ? 0 : unfound(state.os), output: found ? `${asked}\n` : '' };
    }
    const word = /^command -v "\$1" >\/dev\/null 2>&1 \|\| echo (?<word>\w+)$/u.exec(line)?.groups?.word;
    return word === undefined ? undefined : { exit: 0, output: found ? '' : `${word}\n` };
}
