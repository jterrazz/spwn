import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { cloned, said } from './fleet.ts';
import type { Said } from './fleet.ts';

// value: a command answered with `--json`.
export function asked(place: Place, ...args: readonly string[]): Said {
    return said(place, [...args, '--json']);
}

// value: how a command ended: its exit, the code of its refusal, and the code of the cause under it; no code for one
// that did what it was asked.
export function refusal(ran: Said): readonly [number, string, string] {
    const read: unknown = JSON.parse(ran.stdout);
    const error: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'error') : undefined;
    const field = (name: string): string => {
        const value: unknown =
            typeof error === 'object' && error !== null ? Reflect.get(error, name) : undefined;
        return typeof value === 'string' ? value : '';
    };
    return [ran.exit, field('code'), /^[a-z]+\.[a-z-]+(?=: )/u.exec(field('cause'))?.[0] ?? ''];
}

export const done = [0, '', ''] as const;

// value: a fleet of the proof, its files by their paths, cloned as the owner keeps it and added to the Library.
export function followed(place: Place, files: Readonly<Record<string, string>>): string {
    const from = join(homed(), 'fleet');
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(join(from, path, '..'), { recursive: true });
        writeFileSync(join(from, path), text);
    }
    const clone = cloned(homed(), from);
    said(place, ['sources', 'add', 'fleet', '--clone', clone]);
    return clone;
}

// value: a program of the guest replaced by a script of `sh`; what is answered puts the program back.
export function replaced(place: Place, program: string, script: string): () => void {
    const at = join(place.machines, 'programs', program);
    const before = readFileSync(at);
    writeFileSync(at, script);
    return () => {
        writeFileSync(at, before);
    };
}
