import { createHash } from 'node:crypto';

import { failed } from '../../contract/errors.ts';
import type { Entry } from '../../contract/git.ts';
import type { Talk } from '../../contract/local.ts';
import { Answers } from '../domain/batch.ts';
import type { Answered } from '../domain/batch.ts';
import { entriesOf, kinds, treeOf } from '../domain/objects.ts';

export const errForged = new Error('an object of the clone is not the one its name says');

const encoder = new TextEncoder();

// value: the name an object's bytes give it: the sum, by the algorithm its length says, of its kind, its size and its
// bytes.
export function nameOf(kind: string, bytes: Uint8Array, length: number): string {
    return createHash(length === 64 ? 'sha256' : 'sha1')
        .update(encoder.encode(`${kind} ${String(bytes.length)}\0`))
        .update(bytes)
        .digest('hex');
}

// value: the steps of a folder of a repository, none for its root; a folder that is no clean path below the root, a
// step empty, `.` or `..`, is refused.
export function stepsOf(folder: string): readonly string[] {
    if (folder === '') {
        return [];
    }
    const steps = folder.split('/');
    if (steps.some((step) => step === '' || step === '.' || step === '..')) {
        throw failed.of(`a folder of a clone is a clean path below its root: ${folder}`);
    }
    return steps;
}

// value: an object asked of git: its kind, its name, its path in the repository and how many steps of the folder lie
// above it.
type Asked = {
    readonly kind: 'commit' | 'tree';
    readonly name: string;
    readonly path: string;
    readonly step: number;
};

// invariant: a commit's tree is read below a folder in one talk with `git cat-file --batch`: the commit first, then
// each tree that names the next step of the folder alone, then every tree below it, each asked once its parent was
// read and checked; every object answered is the one asked, of the kind asked, and its bytes sum, with that kind and
// their size, to its name, else errForged. A tree beside the folder is never asked, and its entries never answered; a
// step that names no tree ends the descent there, the file it names, a link among them, answered as it is. The talk
// ends once nothing asked is left unanswered, or at the first failure, which `entries` then throws.
export class Descent {
    readonly #answers = new Answers();
    readonly #asked: Asked[] = [];
    readonly #entries: Entry[] = [];
    readonly #steps: readonly string[];
    #failure: Error | undefined;

    constructor(commit: string, steps: readonly string[]) {
        this.#steps = steps;
        this.#asked.push({ kind: 'commit', name: commit, path: '', step: 0 });
    }

    talk(): Talk {
        return {
            first: encoder.encode(`${this.#asked[0]?.name ?? ''}\n`),
            next: (said) => this.#next(said),
        };
    }

    entries(): readonly Entry[] {
        if (this.#failure !== undefined) {
            throw this.#failure;
        }
        if (this.#asked.length > 0) {
            throw failed.of('git answered not every object asked of it');
        }
        return this.#entries;
    }

    #next(said: Uint8Array): Uint8Array | undefined {
        if (this.#failure !== undefined) {
            return undefined;
        }
        try {
            const asking: Asked[] = [];
            for (const answered of this.#answers.add(said)) {
                const asked = this.#asked.shift();
                if (asked === undefined) {
                    throw failed.of('git answered an object never asked of it');
                }
                asking.push(...this.#read(asked, answered));
            }
            this.#asked.push(...asking);
            if (this.#asked.length === 0) {
                return undefined;
            }
            return encoder.encode(asking.map((one) => `${one.name}\n`).join(''));
        } catch (error) {
            this.#failure = error instanceof Error ? error : failed.of(String(error));
            return undefined;
        }
    }

    #read(asked: Asked, answered: Answered): readonly Asked[] {
        if (
            answered.name !== asked.name ||
            answered.kind !== asked.kind ||
            nameOf(asked.kind, answered.bytes, asked.name.length) !== asked.name
        ) {
            throw errForged;
        }
        if (asked.kind === 'commit') {
            const tree = treeOf(answered.bytes, asked.name.length);
            if (tree === '') {
                throw failed.of(`git holds a commit that names no tree: ${asked.name}`);
            }
            return [{ kind: 'tree', name: tree, path: '', step: 0 }];
        }
        return this.#below(asked, answered.bytes);
    }

    #below(asked: Asked, bytes: Uint8Array): readonly Asked[] {
        const asking: Asked[] = [];
        for (const { mode, name, object } of entriesOf(bytes, asked.name.length / 2)) {
            const reaching = asked.step < this.#steps.length;
            if (reaching && name !== this.#steps[asked.step]) {
                continue;
            }
            const path = asked.path === '' ? name : `${asked.path}/${name}`;
            const type = kinds.get(mode) ?? 'blob';
            if (type === 'tree') {
                asking.push({
                    kind: 'tree',
                    name: object,
                    path,
                    step: asked.step + (reaching ? 1 : 0),
                });
            } else {
                this.#entries.push({ mode, object, path, type });
            }
        }
        return asking;
    }
}
