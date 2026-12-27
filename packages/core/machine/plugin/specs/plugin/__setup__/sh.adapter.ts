import type { Ran } from '../../../../../extension/machine.ts';
import { followAnswers } from './follow.adapter.ts';

// value: what a machine's shell reads of its state: what it holds, and its system, `bare macos` a Mac with no Homebrew.
type State = { readonly held: Set<string>; readonly os: string };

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

// value: whether the user's PATH finds a command, a manager held by its name or the one its system has among them, but
// for a Linux with no apt (`no-apt`), and `true`, which every shell has.
function finds({ held, os }: State, name: string): boolean {
    const its = held.has('no-apt') ? undefined : native.get(os);
    return (
        name === 'true' ||
        held.has(`command:${name}`) ||
        held.has(name) ||
        its === name.replace('/usr/bin/', '')
    );
}

// value: the status `command -v` ends with for a command that is not found, by the shell `/bin/sh` is: dash on Ubuntu,
// bash on a Mac (read on ubuntu:24.04 and on macOS 27, 2026-12-22).
const unfound = new Map([
    ['bare macos', 1],
    ['linux', 127],
    ['macos', 1],
]);

// value: what a shell answers of a command: by its status, or by the word it is told to print of one not found.
function commandAnswers(state: State, line: string, name: string): Ran | undefined {
    const found = finds(state, name);
    if (line === 'command -v "$1"') {
        return found
            ? { exit: 0, output: `${name}\n` }
            : { exit: unfound.get(state.os) ?? 1, output: '' };
    }
    const word = /^command -v "\$1" >\/dev\/null 2>&1 \|\| echo (?<word>\w+)$/u.exec(line)?.groups
        ?.word;
    return word === undefined ? undefined : { exit: 0, output: found ? '' : `${word}\n` };
}

// value: what the shell named from the root answers of a path, there when the state holds it as `path:<path>`, or, written
// from the home and read under `$HOME`, as `path:~/<path>`, and of a command (`command -v`).
export function shellAnswers(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , asked] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || asked === undefined) {
        return followAnswers(state, argv);
    }
    const home = /^test -[dex] "(?<home>\$HOME\/)?\$1"$/u.exec(line);
    return home === null
        ? commandAnswers(state, line, asked)
        : {
              exit: state.held.has(`path:${home[1] === undefined ? '' : '~/'}${asked}`) ? 0 : 1,
              output: '',
          };
}

// value: what a zsh that does not look in that folder of the home prints when it is asked.
export const elsewhere = '\n%% not looked in .local/bin\n';

// value: where a Linux of the world finds Node, by what put it there: apt, mise, or a person, by the version it says
// (`node:<version>`), in the account's own shell alone (`nvm:<version>`); any other program is where a person put it
// (`copy:<path>`). `shell-silent` is a shell that does not answer.
function nodesOf(held: ReadonlySet<string>): readonly (readonly [string, string])[] {
    const by = (start: string) =>
        [...held].filter((one) => one.startsWith(start)).map((one) => one.slice(start.length));
    return [
        ...by('mise:node@').map((one) => ['/home/me/.local/bin/node', `v${one}`] as const),
        ...by('node:').map((one) => ['/usr/local/bin/node', one] as const),
        ...(held.has('apt:nodejs')
            ? [['/usr/bin/node', by('apt-node:')[0] ?? 'v18.19.1'] as const]
            : []),
    ];
}

// value: one copy of a program as a shell of the machine says it, or none.
function block(one: readonly string[] | undefined): string {
    return ['%% found', ...(one ?? []), '%% end', ''].join('\n');
}

function foundAnswers(held: ReadonlySet<string>, argv: readonly string[]): Ran | undefined {
    if (argv[2]?.includes('echo "%% found"') !== true) {
        return undefined;
    }
    const [first] = nodesOf(held);
    const nvm = [...held].find((one) => one.startsWith('nvm:'))?.slice('nvm:'.length);
    const own = nvm === undefined ? first : [`/home/me/.nvm/versions/node/${nvm}/bin/node`, nvm];
    const name = argv.at(-1) === 'node';
    const copy = [...held].find(
        (one) => one.startsWith('copy:') && one.endsWith(`/${argv.at(-1)}`),
    );
    const other = copy === undefined ? [] : [copy.slice('copy:'.length), '1.0.0'];
    return {
        exit: held.has('shell-silent') ? 1 : 0,
        output: [
            block(name ? first : other),
            held.has('shell-silent') ? '' : block(name ? own : other),
        ].join(''),
    };
}

// value: what the account's own shell says of its path: a zsh that does not look in `~/.local/bin` (`zsh-elsewhere`), or
// nothing.
export function terminalAnswers(
    held: ReadonlySet<string>,
    argv: readonly string[],
): Ran | undefined {
    const found = foundAnswers(held, argv);
    if (found !== undefined) {
        return found;
    }
    if (argv[2]?.startsWith('u=$(/usr/bin/id -un)\ns=$(/usr/bin/dscl ') !== true) {
        return undefined;
    }
    return { exit: 0, output: held.has('zsh-elsewhere') ? elsewhere : '' };
}
