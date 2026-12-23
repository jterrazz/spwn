import type { Dumped } from '../../../contract/provider.ts';
import { held as object, printed, text } from './read.ts';

// value: the global packages Bun holds, as `bun pm ls -g` prints them: each line after the branch of its tree read as
// `name@version`, a scoped `@scope/name` whole (plan amendment 204 (c)), and a version that is an address too.
export function packages(output: string): readonly Dumped[] {
    return output.split('\n').flatMap((line) => {
        const entry = /^[└├]── (?<name>@?[^@\s]+)@(?<version>\S+)$/u.exec(line.trim())?.groups;
        return entry?.name === undefined ? [] : [{ name: entry.name, version: entry.version }];
    });
}

export function globals(output: string): readonly string[] {
    return packages(output).map((one) => one.name);
}

// value: the line that reads Bun's global folder from the head of its list.
const root = String.raw`root=$(printf '%s\n' "$list" | /usr/bin/sed -n '1s/ node_modules (.*//p')`;
const usual = 'PATH="$PATH:$HOME/.bun/bin"';

// value: Bun's list, then what its global folder holds beside it: its lock, whether it keeps any package, and its
// `package.json`. Its usual folder closes the PATH, so a Bun a short PATH misses is found.
export const holding = [
    usual,
    'list=$(bun pm ls -g) || exit 1',
    String.raw`printf '%s\n' "$list"`,
    root,
    'if [ -f "$root/bun.lock" ] || [ -f "$root/bun.lockb" ]; then echo "==lock=="; fi',
    'for one in "$root"/node_modules/*; do if [ -d "$one" ]; then echo "==kept=="; break; fi; done',
    'if [ -f "$root/package.json" ]; then echo "==file=="; /bin/cat "$root/package.json"; fi',
].join('\n');

function askedIn(file: string): readonly string[] | undefined {
    const read = printed(file);
    return read === undefined
        ? undefined
        : ['dependencies', 'devDependencies', 'optionalDependencies'].flatMap((key) =>
              Object.keys(object(Reflect.get(read, key)) ?? {}),
          );
}

// value: Bun's global folder, as the head of its list names it.
function folderOf(list: string): string {
    return /^(?<root>.+) node_modules \(/mu.exec(list)?.groups?.root ?? 'its global folder';
}

function differing(one: readonly string[], other: readonly string[]): readonly string[] {
    return [
        ...one.filter((name) => !other.includes(name)),
        ...other.filter((name) => !one.includes(name)),
    ];
}

// invariant: Bun's list ends 0 whatever its files are, and its next command makes the folder agree with them: with no
// `package.json` it removes every other package, with no lock it may move them (Bun 1.5.0). So nothing is asked of a Bun
// whose list, file and lock do not say the same.
export function refuses(output: string): string | undefined {
    const [list = '', file] = output.split('==file==\n');
    if (!/ node_modules \(\d+ installed\)/u.test(list)) {
        return 'its list of global packages is not one Spwn can read';
    }
    const names = globals(list);
    const folder = folderOf(list);
    const asked = file === undefined ? [] : askedIn(file);
    if (asked === undefined || (file === undefined && list.includes('==kept=='))) {
        return 'the package.json of its global packages is missing or cannot be read, so a command of Bun could remove them';
    }
    if (list.includes('==kept==') && !list.includes('==lock==')) {
        return `the lock file of its global packages is missing, so a command of Bun could move them to another version. \`bun install\` run in ${folder} writes it again, and can move them itself`;
    }
    const apart = differing(names, asked);
    if (apart.length > 0) {
        return `its list and the package.json of its global packages disagree about ${apart.join(', ')}. \`bun install\` run in ${folder} puts back what that file asks for`;
    }
    return undefined;
}

// value: whether Bun can write its folder of commands (`closed/`), without which it installs a package, links none of its
// commands and fails (Bun 1.5.0); whether one of the commands named has no file in Spwn's folder of links and none can be
// put there (`unlinked`), so it would be installed where no shell finds it; then which of the commands named are there as something else than the package: a file,
// or a link that leads elsewhere. A link to the package whose folder is gone is still its own.
export const there = [
    usual,
    'bin=$(bun pm bin -g) || exit 1',
    'list=$(bun pm ls -g) || exit 1',
    root,
    '[ -n "$bin" ] && [ -n "$root" ] || exit 1',
    '[ ! -d "$bin" ] || [ -w "$bin" ] || echo "closed/$bin"',
    'name=$1; shift',
    'links=$HOME/.local/bin; up=$links',
    'while [ ! -e "$up" ] && [ "$up" != / ]; do up=$(/usr/bin/dirname "$up"); done',
    'if [ "$bin" != "$links" ] && ! { [ -d "$up" ] && [ -w "$up" ]; }; then',
    '    for one; do [ -e "$links/$one" ] || [ -L "$links/$one" ] || { echo unlinked; break; }; done',
    'fi',
    'own=$(cd "$root/node_modules/$name" 2>/dev/null && pwd -P) || own=',
    'for one; do',
    '    file="$bin/$one"',
    '    if [ -L "$file" ]; then',
    '        to=$(readlink "$file")',
    '        at=$(cd "$bin" && cd "$(dirname "$to")" 2>/dev/null && pwd -P) || at=',
    '        if [ -n "$at" ] && [ -n "$own" ]; then',
    '            case $at/ in "$own"/*) continue ;; esac',
    '        elif [ -z "$at" ]; then',
    '            case $to in */install/global/node_modules/"$name"/*) continue ;; esac',
    '        fi',
    '    elif [ ! -e "$file" ]; then',
    '        continue',
    '    fi',
    '    echo "taken/$one"',
    'done',
].join('\n');

export function closed(output: string): string | undefined {
    return /^closed\/(?<folder>.+)$/mu.exec(output)?.groups?.folder;
}

export function unlinked(output: string): boolean {
    return /^unlinked$/mu.test(output);
}

export function taken(output: string): readonly string[] {
    return output.split('\n').flatMap((line) => (line.startsWith('taken/') ? [line.slice(6)] : []));
}

// value: the commands a package declares: one text is a command of the package's own name, its scope apart. None are
// read of an answer that is not one package, or of one that names a folder of them (`directories.bin`).
export function brings(name: string, output: string): readonly string[] | undefined {
    const read = printed(output);
    if (read === undefined || text(object(Reflect.get(read, 'directories')), 'bin') !== '') {
        return undefined;
    }
    const bin: unknown = Reflect.get(read, 'bin');
    return typeof bin === 'string' ? [name.replace(/^.*\//u, '')] : Object.keys(object(bin) ?? {});
}
