import type { Context, Home, Machine } from '@spwn/core/extension';

import { relative, rooted } from '../domain/disk.ts';
import { asked } from './disk.ts';

const opens = [
    "case $HOME in /*) ;; *) echo 'the machine named no home'; exit 4;; esac;",
    'cd -- "$HOME" || exit 4;',
    `w() { a=; r=$1; while [ -n "$r" ]; do p=\${r%%/*}; a=\${a:+$a/}$p;`,
    `case $r in */*) r=\${r#*/};; *) r=;; esac;`,
    String.raw`if [ -L "$a" ]; then printf '%s is a link\n' "$a"; exit 3; fi;`,
    '[ -e "$a" ] || return 1; done; return 0; };',
    "c() { if [ -L .local/state ]; then echo '.local/state is a link'; exit 12; fi;",
    `for o in .local/state/* .local/state/.[!.]*; do [ -e "$o" ] || continue; n=\${o#.local/state/};`,
    'for k in .local/state .local/share .config .cache; do case "$1/" in "$k/$n/"*)',
    String.raw`printf '%s is kept by %s\n' "$1" "$n"; exit 12;; esac; done; done; };`,
].join(' ');

// invariant: the scripts a virtual machine's home is reached by, each run by `sh` in the home the machine names, its
// folders handed as words and never written in its text. `w` walks a path from the home and refuses a link on its
// way (exit 3); `c` refuses a name in a folder another program keeps in the home, each program named by its folder of
// state (exit 12). Every judgement comes before the first change.
export const scripts = {
    claim: `${opens} c "$1"`,
    erase: [
        opens,
        'w "$1" || exit 0; [ -d "$1" ] || exit 0; c "$1"; u=$(id -u);',
        `[ -z "$(find "$1" ! -user "$u" -print | head -n 1)" ] || { printf '%s holds a file of another account\\n' "$1"; exit 5; };`,
        `[ "$(find "$1" | wc -l)" -eq "$(find "$1" -xdev | wc -l)" ] || { printf '%s holds a folder of another disk\\n' "$1"; exit 6; };`,
        'd="$(dirname -- "$1")/.$(basename -- "$1").erased.$$";',
        'mv -- "$1" "$d" || exit 2; rm -rf -- "$d"',
    ].join(' '),
    holds: `${opens} w "$1" || exit 1; [ -d "$1" ] || exit 1; exit 0`,
    make: `${opens} c "$1"; w "$1"; mkdir -p -- "$1"`,
    move: [
        opens,
        'c "$1"; c "$2";',
        `w "$1" || { printf '%s is not there\\n' "$1"; exit 1; }; [ -d "$1" ] || exit 1;`,
        `if w "$2"; then printf '%s holds something\\n' "$2"; exit 8; fi;`,
        `[ -z "$(find "$1" -type l -print | head -n 1)" ] || { printf '%s holds a link\\n' "$1"; exit 3; };`,
        `[ -z "$(find "$1" ! -type d -links +1 -print | head -n 1)" ] || { printf '%s holds a file of a second name\\n' "$1"; exit 7; };`,
        `p=$(dirname -- "$2"); [ -d "$p" ] || { printf '%s is not there\\n' "$p"; exit 1; };`,
        't="$p/.$(basename -- "$2").moving.$$";',
        `cp -Rp -- "$1" "$t" && diff -r -- "$1" "$t" > /dev/null || { rm -rf -- "$t"; printf '%s was not copied whole\\n' "$1"; exit 9; };`,
        `if [ -e "$2" ] || [ -L "$2" ]; then rm -rf -- "$t"; printf '%s holds something\\n' "$2"; exit 8; fi;`,
        'mv -- "$t" "$2" || { rm -rf -- "$t"; exit 2; };',
        `diff -r -- "$1" "$2" > /dev/null || { printf '%s changed while it moved, so it is kept\\n' "$1"; exit 9; };`,
        'rm -rf -- "$1"',
    ].join(' '),
    read: [
        opens,
        'w "$1" || exit 1; [ -f "$1" ] || exit 1;',
        `[ -z "$(find "$1" -links +1 -print)" ] || { printf '%s has a second name\\n' "$1"; exit 7; };`,
        `[ "$(wc -c < "$1")" -le 65536 ] || { printf '%s is past 64 KiB\\n' "$1"; exit 10; };`,
        'cat -- "$1"',
    ].join(' '),
} as const;

type Script = keyof typeof scripts;

// invariant: a script runs only on names that are clean paths below the home; its answer is its exit, and a script
// that could not run, or ended past the exits it declares, is an error in the words it printed.
async function ran(
    context: Context,
    machine: Machine,
    script: Script,
    ...names: readonly string[]
): Promise<{ readonly exit: number; readonly output: string }> {
    for (const name of names) {
        if (!relative(name)) {
            throw new Error(`${name} is no clean path below the home`);
        }
    }
    return await machine.run(context, 'sh', '-c', scripts[script], 'sh', ...names);
}

function failure(said: { readonly exit: number; readonly output: string }): Error {
    const words = said.output.trim();
    return new Error(words === '' ? `exit ${String(said.exit)}` : words);
}

async function done(
    context: Context,
    machine: Machine,
    script: Script,
    ...names: readonly string[]
): Promise<void> {
    const said = await ran(context, machine, script, ...names);
    if (said.exit !== 0) {
        throw failure(said);
    }
}

// value: the home of a virtual machine, reached by the commands it runs, since the files of a home are reached
// through the door on This Mac alone (plan amendment 158 (S3)); its answers hold to what `Home` says of each.
export function commanded(machine: Machine): Home {
    return {
        erase: async (context, folder) => {
            await done(context, machine, 'erase', folder);
        },
        holds: async (context, folder) => {
            const said = await ran(context, machine, 'holds', folder);
            if (said.exit === 0 || said.exit === 1) {
                return said.exit === 0;
            }
            throw failure(said);
        },
        make: async (context, folder) => {
            await done(context, machine, 'make', folder);
        },
        move: async (context, from, to) => {
            await done(context, machine, 'move', from, to);
        },
        read: async (context, file) => {
            const said = await ran(context, machine, 'read', file);
            if (said.exit === 1) {
                return [new Uint8Array(), false];
            }
            if (said.exit !== 0) {
                throw failure(said);
            }
            return [new TextEncoder().encode(said.output), true];
        },
        within: async (context, path) => {
            const home = await asked(context, machine);
            const prefix = home === '/' ? '/' : `${home}/`;
            if (!rooted(path) || !path.startsWith(prefix) || path === prefix) {
                return ['', false];
            }
            const name = path.slice(prefix.length);
            await done(context, machine, 'claim', name);
            return [name, true];
        },
    };
}
