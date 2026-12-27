import { aptMark } from './pathed.ts';

// value: the words that say, as the user, which of the names given apt marks automatic, and every install of apt's own
// history that names one of them, oldest first (Ubuntu 24.04 and 26.04, 2026-12-23).
export const remembering = [
    `m=$(${aptMark} showauto) || exit 1`,
    String.raw`for n in "$@"; do printf '%s\n' "$m" | /usr/bin/grep -Fqx -- "$n" && echo "auto $n"; done`,
    'for f in $(/usr/bin/ls -rv /var/log/apt/history.log* 2>/dev/null); do /usr/bin/zcat -f "$f" || exit 1; done |',
    String.raw`/usr/bin/grep "^Install: " | /usr/bin/grep -F -- "$(printf ' %s:\n' "$@")"`,
    ':',
].join('\n');

type Entry = ReadonlyMap<string, boolean>;

// value: the packages one install of the history brought, and whether each came automatically.
function entryOf(line: string): Entry {
    const found = line.matchAll(/ (?<name>[a-z0-9][a-z0-9+.-]*):[a-z0-9-]+ \((?<says>[^)]*)\)/gu);
    return new Map(
        [...found].map(({ groups }) => [
            groups?.name ?? '',
            groups?.says?.endsWith(', automatic') === true,
        ]),
    );
}

// invariant: a package goes with the one Spwn installed only when apt itself marks it automatic, and the last install
// that put it there is the very one that last put there a package Spwn takes back. A package a person asked for, one that
// was there before, one of another architecture, or one the history does not tell of, is none.
export function broughtWith(
    output: string,
    taken: readonly string[],
    wider: readonly string[],
): boolean {
    const lines = output.split('\n');
    const entries = lines.filter((line) => line.startsWith('Install: ')).map(entryOf);
    const lastOf = (name: string) => entries.findLast((entry) => entry.has(name));
    const theirs = new Set(taken.map(lastOf));
    return wider.every((name) => {
        const entry = lastOf(name);
        return (
            entry !== undefined &&
            theirs.has(entry) &&
            entry.get(name) === true &&
            lines.includes(`auto ${name}`)
        );
    });
}
