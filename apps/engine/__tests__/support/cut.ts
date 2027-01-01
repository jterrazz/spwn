import type { Files } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { swapped } from '../../swapped.ts';
import { local, short } from './ground.ts';

const context = background();
export const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
export const file = 'machinefiles/dev.yaml';

// value: a folder of the owner's with one file, its rights given, and the system's own way to visit it.
export async function ground() {
    const above = short();
    const root = join(above, 'fleet');
    mkdirSync(join(root, 'machinefiles'), { recursive: true });
    writeFileSync(join(root, file), 'was\n');
    for (const [at, mode] of [
        ['', 0o755],
        ['machinefiles', 0o755],
        [file, 0o640],
    ] as const) {
        chmodSync(join(root, at), mode);
    }
    mkdirSync(join(above, 'home'), { mode: 0o700 });
    const { visited } = await local(join(above, 'home'), join(above, 'home', 'state'));
    return { root, visited };
}

// value: what stands in the folder of the file, and what the file says.
export function stands(root: string) {
    const beside = readdirSync(join(root, 'machinefiles')).filter((name) => name !== 'dev.yaml');
    return {
        kept: beside.map((name) => readFileSync(join(root, 'machinefiles', name), 'utf8')),
        says: existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : 'nothing',
    };
}

export type Save = (root: string, text: string) => void;

export const inPlace: Save = (root, text) => {
    writeFileSync(join(root, file), text);
};
export const byRename: Save = (root, text) => {
    const aside = join(root, 'machinefiles', 'theirs.tmp');
    writeFileSync(aside, text, { mode: 0o644 });
    renameSync(aside, join(root, file));
};

// value: the files of a folder, with somebody else's save just before the steps of those numbers.
export function between(files: Files, steps: ReadonlyMap<number, () => void>): Files {
    let step = 0;
    const named = new Set(['exchange', 'read', 'remove', 'write']);
    return new Proxy(files, {
        get: (target, key) => {
            const held: unknown = Reflect.get(target, key);
            if (typeof held !== 'function') {
                return held;
            }
            return (...given: readonly unknown[]): unknown => {
                if (named.has(String(key))) {
                    step += 1;
                    steps.get(step)?.();
                }
                return Reflect.apply(held, target, given) as unknown;
            };
        },
    });
}

// value: a folder where some steps of a change do something else first, and how the change ended.
export async function endedWith(steps: (root: string) => ReadonlyMap<number, () => void>) {
    const { root, visited } = await ground();
    const asked = visited(root, async (files) => {
        await swapped(context, between(files, steps(root)), {
            data: bytes('is\n'),
            name: file,
            was: bytes('was\n'),
        });
    });
    const [ended] = await Promise.allSettled([asked]);
    const why: unknown = ended?.status === 'rejected' ? ended.reason : '';
    return { ...stands(root), root, why };
}

export const failing = (): never => {
    throw new Error('EIO');
};
