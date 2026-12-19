import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';
import { dirname } from 'node:path/posix';

// value: the file of its own the keys of signing are written to, a path from the home, where each step runs.
const own = '.config/git/spwn-signing';

// value: that file as the global configuration names it, from the home whatever folder the configuration is in: git
// reads a `path` with no `~/` from the folder of the file that holds it, which is not the home when the configuration
// is `~/.config/git/config`.
const named = `~/${own}`;

// value: the key that reads that file: the `path` of a conditional include whose condition holds in every repository.
// No user section has its name, so git opens it at the end of the global configuration, after the user's own keys,
// where an `include.path` added would land in the user's own `[include]`, ahead of them, as git 2.43 did on a bench run
// of 2026-11-30.
const reads = 'includeIf.gitdir:/.path';

// value: the global configuration of git, from the home, which the section that reads the file of its own is added
// to and taken from.
const configuration = '.gitconfig';

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs. Its keys
// are written to a file of its own, read through a section of its own after the user's, so a key the user already had
// is never read, saved or deleted: the undo takes back the section and the file, whatever value was set. Git writes no
// file in a folder that is not there, so the folder is made first; the undo leaves it, since it may be the user's.
export function effect(): Effect {
    return new Effect({
        name: 'git-signing',
        set: signing,
        summary: 'Whether the machine signs its commits, with its own key.',
        undo: [
            writes(
                'stop reading the signing spwn wrote',
                ['git', 'config', '--global', '--fixed-value', '--unset-all', reads, named],
                configuration,
            ),
            writes('remove the file of the signing spwn wrote', ['rm', '-f', own], own),
        ],
    });
}

function signing(value: string): readonly Step[] {
    if (value !== 'on' && value !== 'off') {
        throw new Error('it is `on` or `off`');
    }
    const [sign, does] =
        value === 'on' ? ['true', 'sign every commit'] : ['false', 'sign no commit'];
    return [
        writes('make the folder the signing is written in', ['mkdir', '-p', dirname(own)]),
        writes(
            "sign with the machine's own key",
            ['git', 'config', '--file', own, 'gpg.format', 'ssh'],
            own,
        ),
        writes(does, ['git', 'config', '--file', own, 'commit.gpgsign', sign], own),
        writes(
            "read the signing after the user's own keys",
            ['git', 'config', '--global', '--add', reads, named],
            configuration,
        ),
    ];
}
