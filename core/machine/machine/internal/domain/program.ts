import { program } from '../../../../kernel/configuration/place.ts';
import { macOS } from './machine.ts';

// value: where the guest's own program lies in a machine, from the home of the user the engine logs in as, beside the
// copy written before it is checked and the copy it replaced.
export const programPath = `.local/bin/${program}`;
export const staged = `${programPath}.new`;
export const before = `${programPath}.prev`;

// value: the words that ask the program in its place the version it answers.
export function hello(): readonly string[] {
    return [programPath, '--version'];
}

// value: the words that write the input to the staged copy, its path the script's argument, never a word of it.
export function write(): readonly string[] {
    return [
        'sh',
        '-c',
        'mkdir -p "$(dirname "$1")" && cat > "$1" && chmod 0755 "$1"',
        'sh',
        staged,
    ];
}

// value: the words that sum the installed or staged copy: `shasum` on macOS, `sha256sum` on Linux.
export function sum(system: string, path = staged): readonly string[] {
    return system === macOS ? ['shasum', '-a', '256', path] : ['sha256sum', path];
}

// value: the words that put the staged copy in the program's place in one rename, the program there before kept as
// the copy before by a second name of the same file, made first.
export function swap(): readonly string[] {
    return [
        'sh',
        '-c',
        '{ [ ! -e "$1" ] || ln -f "$1" "$2"; } && mv -f "$3" "$1"',
        'sh',
        programPath,
        before,
        staged,
    ];
}

// value: the staged copy put in place over a program that answered no version, which never becomes the way back.
export function replace(): readonly string[] {
    return ['mv', '-f', staged, programPath];
}

// value: the words that put the copy before back in the program's place in one rename, or take the program away when
// there was none before.
export function back(): readonly string[] {
    return [
        'sh',
        '-c',
        'if [ -e "$2" ]; then mv -f "$2" "$1"; else rm -f "$1"; fi',
        'sh',
        programPath,
        before,
    ];
}

// value: the words that take the staged copy away.
export function discard(): readonly string[] {
    return ['rm', '-f', staged];
}

// value: the sum a summing program printed first on its line, in small letters; empty when it printed none.
export function summed(output: string): string {
    const first = output.trim().split(/\s+/u)[0] ?? '';
    return /^[0-9a-fA-F]{64}$/u.test(first) ? first.toLowerCase() : '';
}

// value: whether a hello answered the version, written with or without its `v`, as its first word: what follows is the
// build it was made from.
export function answers(output: string, version: string): boolean {
    const [said = ''] = output.trim().split(/\s+/u);
    return said.replace(/^v/u, '') === version.replace(/^v/u, '');
}
