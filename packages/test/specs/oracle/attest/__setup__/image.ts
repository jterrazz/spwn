import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { root } from './committed.ts';
import { started, told } from './docker.ts';

const folder = join(import.meta.dir, '../__fixtures__/ubuntu');

// value: the folder CI keeps from one run to the next, with the image the last build made in it.
const kept = join(root, '.artifacts', 'real-ubuntu');

function sumOf(): string {
    const sum = new Bun.CryptoHasher('sha256');
    for (const file of readdirSync(folder).toSorted()) {
        sum.update(`${file}\n`).update(readFileSync(join(folder, file)));
    }
    return sum.digest('hex').slice(0, 12);
}

function build(tag: string): void {
    const words = ['docker', 'build', '-q', '-t', tag, folder];
    for (let left = 2; left > 0; left -= 1) {
        if (started(words).exit === 0) {
            return;
        }
        Bun.sleepSync(5000);
    }
    told(words);
}

// invariant: the image is named by the sum of the files it is made from, and made only where none of that name is held
// or kept: the archive is asked when those files change, three times before a run fails, and by no other run.
export function built(): string {
    const sum = sumOf();
    const tag = `spwn-real-run:${sum}`;
    const file = join(kept, `${sum}.tar`);
    if (started(['docker', 'image', 'inspect', tag]).exit === 0) {
        return tag;
    }
    if (existsSync(file) && started(['docker', 'load', '-q', '-i', file]).exit === 0) {
        return tag;
    }
    build(tag);
    if (process.env.CI !== undefined) {
        mkdirSync(kept, { recursive: true });
        told(['docker', 'save', '-o', file, tag]);
    }
    return tag;
}

if (import.meta.main) {
    built();
}
