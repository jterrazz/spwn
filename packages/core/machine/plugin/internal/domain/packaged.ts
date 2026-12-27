import { visible } from '../../../../kernel/secret/screen.ts';

// invariant: what another program answers is shown with no escape sequence and no control letter but the end of a line.
export function plain(output: string): string {
    return visible(output).replaceAll(/[^\P{Cc}\n]/gu, '');
}

// value: the script that asks macOS which package put a file there: the file a command is, or the first there of the
// paths given, one written from the home (`~/`) read under it. A file that is not there is said by a word, never by a
// status.
export const fileInfo = [
    'kind=$1; shift; at=',
    'if [ "$kind" = command ]; then at=$(command -v "$1") || at=; else',
    '    for one in "$@"; do',
    `        case "$one" in "~/"*) one="$HOME/\${one#??}" ;; esac`,
    '        if [ -z "$at" ] && [ -e "$one" ]; then at=$one; fi',
    '    done',
    'fi',
    '[ -n "$at" ] || { echo absent; exit 0; }',
    'exec /usr/sbin/pkgutil --file-info "$at"',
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
