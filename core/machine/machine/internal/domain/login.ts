import type { Reached } from '../../contract/documents.ts';
import { badCommand } from '../../contract/modes.ts';
import { identified } from './name.ts';

// value: the one ssh a login runs, the system's own, by its path and never through a PATH.
export const ssh = '/usr/bin/ssh';

// value: words as one line a POSIX shell reads back into the same words, each in single quotes.
function quoted(words: readonly string[]): string {
    return words.map((word) => `'${word.replaceAll("'", String.raw`'\''`)}'`).join(' ');
}

// invariant: a login runs the system's own ssh alone, on Spwn's own configuration, and `--` stands before every word
// it is handed, so neither the machine nor its command is ever read as an option: a session asks a terminal, a command
// asks none, unless a person answers it at theirs (`seated`), and crosses as one line, each word quoted whole. The machine is read by the machines' grammar first, and a
// command that is empty or holds a NUL, which no shell carries, is refused; nothing is run here.
export function login(
    reached: Reached,
    words: readonly string[] | undefined,
    seated = false,
): readonly string[] {
    const machine = identified(reached.machine);
    const head = [ssh, '-F', reached.config];
    if (words === undefined) {
        return [...head, '-t', '--', machine];
    }
    if (words.length === 0 || words.some((word) => word.includes('\0'))) {
        throw badCommand.of(machine);
    }
    return [...head, seated ? '-t' : '-T', '--', machine, quoted(words)];
}
