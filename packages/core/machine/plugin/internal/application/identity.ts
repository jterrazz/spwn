import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { ownPath } from '../domain/pathed.ts';
import { pinning } from '../domain/providers/misefile.ts';
import { inC } from '../domain/spoken.ts';

const dollar = '$';
const apt = [
    ownPath,
    `row=$(dpkg-query -W -f='${dollar}{binary:Package} ${dollar}{Version}\\n' "$2")`,
    'set -- "$2" $row',
    `[ "$#" = 3 ] && [ "${dollar}{2%%:*}" = "$1" ] || exit 1`,
    'file="/var/lib/dpkg/info/$2.list"',
    'test -f "$file" && test -r "$file" || exit 1',
    'echo "$3"',
    'stat -c "%i:%.9Z" -- "$file"',
].join('\n');

const homebrew = [
    'if [ "$1" = cask ]; then',
    '    root=$(brew --caskroom)',
    '    file="$root/$2/.metadata/INSTALL_RECEIPT.json"',
    'else',
    '    root=$(brew --cellar)',
    '    set -- "$root/$2"/*',
    '    test "$#" = 1',
    '    file="$1/INSTALL_RECEIPT.json"',
    'fi',
    'test -f "$file" && test ! -L "$file" || exit 1',
    '/usr/bin/plutil -extract time raw -expect integer -o - "$file"',
    '/usr/bin/stat -f "%i:%.9Fc" "$file"',
].join('\n');

// invariant: uv writes its own receipt on every install of a tool, and the package's list of files only when it writes
// the package again: a `--with` moves the first alone, a `uv pip install` inside the tool the second alone, and one more package
// neither, so a copy is both with the sum of the names of its packages. The package's folder is found by its name, compared as the index compares names, and there is exactly one.
const uv = [
    'PATH="$PATH:$HOME/.local/bin"',
    'plain() { printf %s "$1" | tr "[:upper:]" "[:lower:]" | sed -E "s/[-_.]+/-/g"; }',
    'name=$(plain "$2")',
    'root=$(uv tool dir) && [ -n "$root" ] || exit 1',
    'file="$root/$name/uv-receipt.toml"',
    'found=',
    'for one in "$root/$name"/lib/python*/site-packages/*.dist-info; do',
    '    base=$(basename "$one" .dist-info)',
    `    [ "$(plain "${dollar}{base%-*}")" = "$name" ] || continue`,
    '    [ -z "$found" ] || exit 1',
    '    found="$one/RECORD"',
    '    packages=$(cd "$(dirname "$one")" && LC_ALL=C ls -d ./*.dist-info | cksum)',
    `    version="${dollar}{base##*-}"`,
    'done',
    'test -n "$found" || exit 1',
    'for one in "$file" "$found"; do test -f "$one" && test ! -L "$one" || exit 1; done',
    'echo "$version"',
    'if [ "$(uname)" = Darwin ]; then',
    '    /usr/bin/stat -f "%i:%.9Fc" "$file" "$found"',
    'else',
    '    stat -c "%i:%.9Z" -- "$file" "$found"',
    'fi',
    'echo "$packages"',
].join('\n');

// invariant: a package's folder is the one thing of it that only an install of it writes anew. Its files and its command
// are not: Bun links the files from a cache other projects share, so one of theirs moves them. It is read only while
// Bun lists the package as one that was asked for.
const bun = [
    'PATH="$PATH:$HOME/.bun/bin"',
    'list=$(bun pm ls -g)',
    `root=$(printf '%s\\n' "$list" | sed -n '1s/ node_modules (.*//p')`,
    `version=$(printf '%s\\n' "$list" | awk -v own="$2@" 'NR > 1 && index($2, own) == 1 { print substr($2, length(own) + 1) }')`,
    'dir="$root/node_modules/$2"',
    '[ -n "$root" ] && [ -n "$version" ] && [ -d "$dir" ] && [ ! -L "$dir" ] || exit 1',
    'echo "$version"',
    'if [ "$(uname)" = Darwin ]; then /usr/bin/stat -f "%i:%.9Fc" "$dir"; else stat -c "%i:%.9Z" -- "$dir"; fi',
].join('\n');

// invariant: the folder of a version is what an install of it writes anew; the folder above it moves with every other
// version. The version is the one Spwn's own file of mise pins, so a copy no line of that file asks for is not read.
const mise = [
    `t=$2; case "${dollar}{2##*@}" in "$2"|*/*) ;; *) t="${dollar}{2%@*}" ;; esac`,
    pinning,
    '[ -n "$v" ] || exit 1',
    'dir=$(mise -C / where "$t@$v")',
    '[ -d "$dir" ] && [ ! -L "$dir" ] || exit 1',
    'echo "$v"',
    'if [ "$(uname)" = Darwin ]; then /usr/bin/stat -f "%i:%.9Fc" "$dir"; else stat -c "%i:%.9Z" -- "$dir"; fi',
].join('\n');

const one = /^[\w.+~:-]+\n\d+:\d+\.\d{9}$/u;

// value: how a manager is read for the identity of a copy, and the commands a person runs for themselves. A manager of
// evidence (`evident`) is not read by its words: the tool was absent just before the command and is there after it.
const managers = {
    apt: {
        id: one,
        repair: 'sudo apt-get remove',
        script: apt,
        update: { says: 'sudo apt-get install --only-upgrade' },
    },
    brew: {
        id: one,
        repair: 'brew uninstall --formula',
        script: homebrew,
        update: { says: 'brew upgrade --formula' },
    },
    bun: {
        evident: true,
        id: one,
        repair: 'bun remove -g',
        script: bun,
        update: { each: '@latest', says: 'bun add -g' },
    },
    cask: {
        id: one,
        repair: 'brew uninstall --cask',
        script: homebrew,
        update: { says: 'brew upgrade --cask' },
    },
    mise: {
        evident: true,
        id: one,
        repair: 'mise uninstall',
        script: mise,
        update: { each: '', says: 'mise -C / upgrade --bump' },
    },
    uv: {
        evident: true,
        id: /^[\w.+!]+(?:\n\d+:\d+\.\d{9}){2}\n\d+ \d+$/u,
        repair: 'uv tool uninstall',
        script: uv,
        update: { each: '@latest', says: 'uv tool install' },
    },
} as const;

type Identified = {
    readonly evident?: true;
    readonly id: RegExp;
    readonly repair: string;
    readonly script: string;
    // value: the words before the names; a manager that takes one name a run says what follows each (`each`).
    readonly update: { readonly each?: string; readonly says: string };
};

const known: ReadonlyMap<string, Identified> = new Map(Object.entries(managers));

// value: the commands a person runs for packages Spwn leaves, none for a manager it cannot tell a copy of.
export function byHand(
    way: string,
    names: readonly string[],
): undefined | { readonly repair: string; readonly update: string } {
    const by = known.get(way);
    if (by === undefined) {
        return undefined;
    }
    const { each, says } = by.update;
    return {
        repair: `${by.repair} ${names.join(' ')}`,
        update:
            each === undefined
                ? `${says} ${names.join(' ')}`
                : names.map((name) => `${says} ${name}${each}`).join(' && '),
    };
}

export function evident(way: string): boolean {
    return known.get(way)?.evident === true;
}

// invariant: neither a version, an integer install time nor a reusable inode alone identifies a copy. The time is
// read from the epoch and the device left out, since a time zone or a reboot changes them under the same copy.
export async function copyOf(
    context: Context,
    machine: Machine,
    way: string,
    name: string,
): Promise<string | undefined> {
    const by = known.get(way);
    if (by === undefined) {
        return undefined;
    }
    const ran = await machine
        .run(context, ...inC(['/bin/sh', '-ec', by.script, 'sh', way, name]))
        .catch(() => undefined);
    const id = ran?.output.trim() ?? '';
    return ran?.exit === 0 && by.id.test(id) ? id : undefined;
}
