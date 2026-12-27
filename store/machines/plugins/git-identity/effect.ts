import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';
import { dirname } from 'node:path/posix';

import { parseAddress } from './address.ts';

// value: the file of its own the identity is written to, a path from the home, where each step runs.
const own = '.config/git/spwn-identity';

// value: that file as the global configuration names it, from the home whatever folder the configuration is in.
const named = `~/${own}`;

// value: the key that reads that file: the `path` of a conditional include whose condition holds in every repository,
// opened at the end of the global configuration, after every key of the user's own and every file his includes name.
const reads = 'includeIf.gitdir:/.path';

// value: the global configuration of git, from the home.
const configuration = '.gitconfig';

// invariant: the identity is a name and an address, `Name <address>`, written to a file of its own that git reads
// after the user's keys and his includes: a key of his, in his file or in one he includes for some repositories, is
// never read, written, saved or unset, and the undo takes back the section and the file whatever value was set. Each
// step says the key it writes and never its value.
export function effect(): Effect {
    return new Effect({
        name: 'git-identity',
        set: identity,
        summary: "The name and the address the machine's commits are written by.",
        undo: [
            writes(
                'stop reading the identity spwn wrote',
                ['git', 'config', '--global', '--fixed-value', '--unset-all', reads, named],
                configuration,
            ),
            writes('remove the file of the identity spwn wrote', ['rm', '-f', own], own),
        ],
    });
}

// value: the last line of the file, by which the shell that writes it knows it came whole.
const end = '# spwn-end';

// invariant: the name and the address are read on the step's input, since `git config` takes a value only as a word,
// which other programs of the machine read. The file lands whole by a rename, or stays as it was.
const writing = [
    'set -eu',
    'umask 077',
    't=$(mktemp "$1.XXXXXX")',
    `trap 'rm -f "$t"' EXIT`,
    'cat > "$t"',
    `[ "$(tail -n 1 "$t")" = '${end}' ] || { echo 'the identity did not come whole' >&2; exit 1; }`,
    'mv -f "$t" "$1"',
].join('\n');

// value: a value as git reads it back whole from its configuration, whatever it holds.
function quoted(value: string): string {
    return `"${value.replaceAll(/["\\]/gu, String.raw`\$&`)}"`;
}

function section(name: string, address: string): string {
    return `[user]\n\tname = ${quoted(name)}\n\temail = ${quoted(address)}\n${end}\n`;
}

// invariant: fixed-value replacement ensures there is a match even on first set, when unset alone would fail.
// Removing that match before appending moves the identity past paths added since the previous set.
function identity(value: string): readonly Step[] {
    const [name, address] = parsed(value);
    return [
        writes('make the folder the identity is written in', ['mkdir', '-p', dirname(own)]),
        writes('write user.name and user.email', ['/bin/sh', '-c', writing, 'sh', own], own).handed(
            section(name, address),
        ),
        writes(
            'ensure the identity has one include',
            ['git', 'config', '--global', '--fixed-value', '--replace-all', reads, named, named],
            configuration,
        ),
        writes(
            'remove the identity from its previous position',
            ['git', 'config', '--global', '--fixed-value', '--unset-all', reads, named],
            configuration,
        ),
        writes(
            "read the identity after the user's own keys",
            ['git', 'config', '--global', '--add', reads, named],
            configuration,
        ),
    ];
}

// invariant: a value is one line, a name, then an address in angle brackets; a value that is not is refused in a
// sentence that never repeats it.
function parsed(value: string): readonly [name: string, address: string] {
    if (/[\n\r\0]/u.test(value)) {
        throw new Error('it is more than one line: `Name <address>`');
    }
    const read = parseAddress(value);
    if (read === undefined || read[0].trim() === '' || !value.trim().endsWith('>')) {
        throw new Error(
            'it is no identity: a name, then an address in angle brackets, `Name <address>`',
        );
    }
    const [name, address] = [read[0].trim(), read[1]];
    if (/\p{Cc}/u.test(name) || /\p{Cc}/u.test(address)) {
        throw new Error('it holds a control character: `Name <address>` is one line of plain text');
    }
    if (name.includes('�') || address.includes('�')) {
        throw new Error('it holds a byte that is no text: `Name <address>` is plain text');
    }
    return [name, address];
}
