import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { folderAt, said } from './fleet.ts';
import type { Said } from './fleet.ts';

// value: a command answered with `--json`.
export function asked(place: Place, ...args: readonly string[]): Said {
    return said(place, [...args, '--json']);
}

function part(read: unknown, name: string): unknown {
    return typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined;
}

// value: what a command answered, none for one refused; and what the refusal of another is about.
export function answer(ran: Said): unknown {
    return part(JSON.parse(ran.stdout), 'data');
}
export function subject(ran: Said): unknown {
    return part(part(JSON.parse(ran.stdout), 'error'), 'subject');
}

// value: how a command ended: its exit, the code of its refusal, and the code of the cause under it; no code for one
// that did what it was asked.
export function refusal(ran: Said): readonly [number, string, string] {
    const error = part(JSON.parse(ran.stdout), 'error');
    const field = (name: string): string => {
        const value = part(error, name);
        return typeof value === 'string' ? value : '';
    };
    return [ran.exit, field('code'), /^[a-z]+\.[a-z-]+(?=: )/u.exec(field('cause'))?.[0] ?? ''];
}

export const done = [0, '', ''] as const;

// value: a fleet of the proof, its files by their paths, in a folder as the owner keeps it, open in the Library.
export function followed(place: Place, files: Readonly<Record<string, string>>): string {
    const from = join(homed(), 'fleet');
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(join(from, path, '..'), { recursive: true });
        writeFileSync(join(from, path), text);
    }
    const folder = folderAt(homed(), from);
    said(place, ['sources', 'open', folder, '--name', 'fleet']);
    return folder;
}

// value: a plugin of the fleet changed by its owner, as he edits a role in his folder: `added`
// written at its end, or in the place of the words named.
export function edited(folder: string, plugin: string, added: string, place = ''): void {
    const file = join(folder, 'plugins', `${plugin}.yaml`);
    const text = readFileSync(file, 'utf8');
    if (!text.includes(place)) {
        throw new Error(`${plugin} does not say ${place}`);
    }
    writeFileSync(file, place === '' ? `${text}${added}` : text.replace(place, () => added));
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
