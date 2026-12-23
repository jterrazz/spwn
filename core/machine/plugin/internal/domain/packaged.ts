import { visible } from '../../../../kernel/secret/screen.ts';

// invariant: a name or a version another program answers is shown with nothing in it a terminal would obey: no escape
// sequence, and no control letter but the end of a line.
export function plain(output: string): string {
    return visible(output).replaceAll(/[^\P{Cc}\n]/gu, '');
}

// value: the script that asks macOS which package put a file there: the file named by its path, by its path below the
// home, or by the command it is. A file that is not there is said by a word, never by a status.
export const fileInfo = [
    'case "$1" in',
    '    command) p=$(command -v "$2") || p= ;;',
    '    home) p="$HOME/$2" ;;',
    '    *) p=$2 ;;',
    'esac',
    '[ -e "$p" ] || { echo absent; exit 0; }',
    'exec /usr/sbin/pkgutil --file-info "$p"',
].join('\n');

// value: the package macOS names for a file, `unnamed` when it names none, and `absent` with no such file.
export type Package = 'unnamed' | { readonly id: string; readonly version: string };

// invariant: an answer that does not name the file it is about, or names a package with no version, is not whole, and
// says nothing.
export function fileAnswer(output: string): 'absent' | Package | undefined {
    if (output.trim() === 'absent') {
        return 'absent';
    }
    const id = /^pkgid: (?<id>\S+)$/mu.exec(output)?.groups?.id;
    const version = /^pkg-version: (?<version>\S+)$/mu.exec(output)?.groups?.version;
    if (!/^path: /mu.test(output) || (id === undefined) !== (version === undefined)) {
        return undefined;
    }
    return id === undefined || version === undefined ? 'unnamed' : { id, version };
}
