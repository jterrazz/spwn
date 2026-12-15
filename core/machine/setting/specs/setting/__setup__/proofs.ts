import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine as Proved } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { Block } from '../../../../../plugin/block.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import type { Homes, Values } from '../../../internal/application/gateway/contract.ts';

// value: a setting of the proofs that is lines of a file: the value, kept as a block of `.motd`.
export const motd = new Effect({
    blocks: (value) => [new Block({ comment: '#', file: '.motd', lines: [value], mode: 0o600 })],
    name: 'motd',
    summary: 'The words the machine greets with.',
});

// value: a setting of the proofs that keeps one public key, as the store's authorized-key does, written here so the
// core's proof names no plugin of the store.
export const key = new Effect({
    blocks: (value) => [
        new Block({ comment: '#', file: '.ssh/authorized_keys', lines: [value], mode: 0o600 }),
    ],
    name: 'key',
    summary: 'The one key that signs in.',
});

// value: a setting of the proofs, given by code under a name the brick has never heard of.
export const wallpaper = new Effect({
    name: 'wallpaper',
    set: (value) => {
        if (value === 'none') {
            throw new Error('a wallpaper is a colour');
        }
        return [writes(`paint the wall ${value}`, ['paint', value], '.wall')];
    },
    summary: 'The colour of the wall.',
    undo: [writes('strip the wall', ['strip'], '.wall')],
});

// value: an admin setting of the proofs, shaped as the store's never-sleeps: its one step and its undo admin steps, on
// This Mac as on any Mac.
export const awake = new Effect({
    admin: true,
    name: 'awake',
    set: (value) => {
        if (value !== 'on') {
            throw new Error('it takes `on` alone');
        }
        return [
            writes(
                'keep the Mac awake',
                ['/usr/bin/pmset', '-a', 'sleep', '0'],
                '/Library/Preferences/power.plist',
            ).asRoot(),
        ];
    },
    summary: 'Whether the Mac stays awake.',
    thisMac: true,
    undo: [
        writes(
            'let the Mac sleep',
            ['/usr/bin/pmset', '-a', 'sleep', '1'],
            '/Library/Preferences/power.plist',
        ).asRoot(),
    ],
});

// value: the words a step of a setting runs as on a machine: through the machine's own shell, moved to the home of its
// user first, which a home it does not say or cannot enter refuses with 70 (plan amendment 203 (b)), the shell named
// by its absolute path (plan amendment 204).
export function atHome(...words: readonly string[]): readonly string[] {
    return [
        '/bin/sh',
        '-c',
        'h=$HOME; [ -n "$h" ] && [ -d "$h" ] && cd -- "$h" || exit 70; exec "$@"',
        'sh',
        ...words,
    ];
}

// value: a machine of the proofs that has `paint`, a program the proofs make up for `wallpaper`: it paints the wall
// a colour it has, and has no red, which it refuses with exit 1; and `strip`, which takes the colour back, and refuses
// a paper that is glued, with exit 1. It answers each only from the home of its user, as a step of a setting runs.
export function painted(name: string, part: Extension, glued = false): Proved {
    return newMachine(name, part)
        .answer('', 0, ...atHome('paint', 'blue'))
        .answer('paint: no red paint\n', 1, ...atHome('paint', 'red'))
        .answer(glued ? 'strip: the paper is glued\n' : '', glued ? 1 : 0, ...atHome('strip'));
}

// value: values that refuse every read and every write.
export const full: Values = {
    get: async () => {
        await Promise.resolve();
        throw new Error('the disk is full');
    },
    set: async () => {
        await Promise.resolve();
        throw new Error('the disk is full');
    },
    unset: async () => {
        await Promise.resolve();
        throw new Error('the disk is full');
    },
};

// value: a folder of the proofs, removed as the proof process exits.
export function folder(): string {
    const made = mkdtempSync(join(tmpdir(), 'setting-'));
    process.once('exit', () => {
        rmSync(made, { force: true, recursive: true });
    });
    return made;
}

// value: a home of the proofs seeded with the files given, each made its user's alone.
export function seed(files: Readonly<Record<string, string>>): string {
    const home = folder();
    for (const [name, content] of Object.entries(files)) {
        const at = join(home, name);
        mkdirSync(dirname(at), { mode: 0o700, recursive: true });
        writeFileSync(at, content, { mode: 0o600 });
        chmodSync(at, 0o600);
    }
    return home;
}

// value: the door of a home through the engine's own door of files below it.
export function doorOf(home: string): Homes {
    return async (_context: Context, _machine: Machine): Promise<Files> => await filesAt(home);
}

// value: a home of its own for each machine named, seeded with the files given, each read and written through the
// door of the files; any other machine's home has no door.
export function homed(seeds: Readonly<Record<string, Readonly<Record<string, string>>>>): Homes {
    const homes = new Map(Object.entries(seeds).map(([machine, files]) => [machine, seed(files)]));
    return async (_context, machine) => {
        const home = homes.get(machine.name());
        if (home === undefined) {
            throw new Error('no door reaches this home');
        }
        return await filesAt(home);
    };
}

function base64(bytes: readonly number[]): string {
    return Buffer.from(bytes).toString('base64');
}

// value: a count as four bytes, the highest first.
function length(count: number): readonly number[] {
    return [2 ** 24, 2 ** 16, 2 ** 8, 1].map((place) => Math.floor(count / place) % 256);
}

// value: the permission bits of a mode.
function permissions(mode: number): number {
    return mode % 0o1000;
}

// value: a public key of the kind ed25519 as `ssh-keygen` writes it, its body made of the byte given.
export function publicKey(byte: number): string {
    const kind = 'ssh-ed25519';
    const body = [
        ...length(kind.length),
        ...Buffer.from(kind),
        ...length(32),
        ...Array.from({ length: 32 }, () => byte),
    ];
    return `${kind} ${base64(body)} owner@mac`;
}

// value: every file below a home, by its path, as its mode and its bytes.
export function tree(home: string, below = ''): Readonly<Record<string, string>> {
    const held: Record<string, string> = {};
    for (const name of readdirSync(join(home, below)).toSorted()) {
        const path = below === '' ? name : `${below}/${name}`;
        const stat = statSync(join(home, path));
        if (stat.isDirectory()) {
            Object.assign(held, tree(home, path));
        } else {
            held[path] =
                `${permissions(stat.mode).toString(8)} ${readFileSync(join(home, path), 'utf8')}`;
        }
    }
    return held;
}

// value: the bytes of a file of a home, and its permission bits.
export function read(home: string, name: string): readonly [string, number] {
    const at = join(home, name);
    return [readFileSync(at, 'utf8'), permissions(statSync(at).mode)];
}

export function overwrite(home: string, name: string, content: string): void {
    writeFileSync(join(home, name), content, { mode: 0o600 });
}

export function loosen(home: string, name: string): void {
    chmodSync(join(home, name), 0o777);
}

export function modeOf(home: string, name: string): number {
    return permissions(statSync(join(home, name)).mode);
}

// value: whether the group or the others of a name may write it: a digit of its mode that holds the write bit.
export function othersWrite(home: string, name: string): boolean {
    const mode = modeOf(home, name);
    return [Math.floor(mode / 0o10) % 0o10, mode % 0o10].some((digit) =>
        [2, 3, 6, 7].includes(digit),
    );
}

export function fails(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
