// outside: `setsid` runs a program at the head of a session of its own. A Linux guest has one, a Mac guest has none.
const setsid = `#!/usr/bin/env perl
use POSIX ();
POSIX::setsid();
exec {$ARGV[0]} @ARGV or exit 126;
`;

// value: the programs of a guest that signs in to GitHub by the `gh` given, over the shell of this computer.
export function signing(gh: string): Readonly<Record<string, string>> {
    const sh = 'PATH="$(cd "$(dirname "$0")" && pwd):/usr/bin:/bin" exec /bin/sh "$@"\n';
    return { gh, setsid, sh };
}
