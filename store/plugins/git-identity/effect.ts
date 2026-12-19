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

// invariant: fixed-value replacement ensures there is a match even on first set, when unset alone would fail.
// Removing that match before appending moves the identity past paths added since the previous set.
function identity(value: string): readonly Step[] {
    const [name, address] = parsed(value);
    return [
        writes('make the folder the identity is written in', ['mkdir', '-p', dirname(own)]),
        writes('write user.name', ['git', 'config', '--file', own, 'user.name', name], own),
        writes('write user.email', ['git', 'config', '--file', own, 'user.email', address], own),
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
