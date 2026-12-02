import { macOS } from './machine.ts';

// value: where the guest's own program lies in a machine, from the home of the user the engine logs in as, beside the
// copy written before it is checked and the copy it replaced.
export const programPath = '.local/bin/spwn-next';
export const staged = `${programPath}.new`;
export const before = `${programPath}.prev`;

// value: the words that ask the program in its place the version it answers.
export function hello(): readonly string[] {
    return [programPath, '--version'];
}

// value: the words that write what the command is handed on its input to the staged copy, its folder made first and
// the copy made runnable; the path is handed to the script as an argument, never written into it.
export function write(): readonly string[] {
    return ['sh', '-c', 'mkdir -p "$(dirname "$1")" && cat > "$1" && chmod 0755 "$1"', 'sh', staged];
}

// value: the words that sum the staged copy in the machine, by the program its system has: `shasum` on macOS,
// `sha256sum` on Linux.
export function sum(system: string): readonly string[] {
    return system === macOS ? ['shasum', '-a', '256', staged] : ['sha256sum', staged];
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

// value: the words that put the staged copy in the program's place in one rename, the copy before left as it is: for a
// program in place that answered no version, which never becomes the way back.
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

// value: whether a hello answered the version, written with or without its `v`.
export function answers(output: string, version: string): boolean {
    return output.trim().replace(/^v/u, '') === version.replace(/^v/u, '');
}
