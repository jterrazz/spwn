import { createHash } from 'node:crypto';

import { verbs } from '../../../../composition.ts';
import type { Judge, Standing } from '../../../../composition.ts';
import type { Command, Ran } from '../../../../contract/local.ts';
import { Recorded } from '../../../__setup__/runner.adapter.ts';

const encoder = new TextEncoder();

// value: an object of git as its store keeps it: its name, the sum of its kind, its size and its bytes, and its bytes.
export function stored(kind: string, body: Uint8Array): readonly [string, Uint8Array] {
    const header = encoder.encode(`${kind} ${String(body.length)}\0`);
    const whole = new Uint8Array(header.length + body.length);
    whole.set(header);
    whole.set(body, header.length);
    return [createHash('sha1').update(whole).digest('hex'), body];
}

// value: the bytes of a tree, each entry its mode, its name and its object's twenty bytes.
export function treeBytes(entries: readonly (readonly [string, string, string])[]): Uint8Array {
    const parts = entries.flatMap(([mode, name, object]) => [
        encoder.encode(`${mode} ${name}\0`),
        Uint8Array.from(Buffer.from(object, 'hex')),
    ]);
    const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

// value: a commit of one file, `plugins/git.yaml` holding `hi`: its blob, its two trees and the commit, each by name.
export const [blob, blobBytes] = stored('blob', encoder.encode('hi'));
export const [plugins, pluginsBytes] = stored('tree', treeBytes([['100644', 'git.yaml', blob]]));
export const [root, rootBytes] = stored('tree', treeBytes([['40000', 'plugins', plugins]]));
export const [head, headBytes] = stored(
    'commit',
    encoder.encode(`tree ${root}\nauthor a <a@a> 0 +0000\ncommitter a <a@a> 0 +0000\n\none\n`),
);

export const objects: ReadonlyMap<string, Uint8Array> = new Map([
    [blob, blobBytes],
    [plugins, pluginsBytes],
    [root, rootBytes],
    [head, headBytes],
]);

export const folder: Standing = { kind: 'folder', mode: 0o755, uid: 501 };
export const file: Standing = { kind: 'file', mode: 0o644, uid: 501 };

// value: what stands at a path of a clone that is sound: its `HEAD`, its `config` and its `packed-refs` files, nothing
// at the two files that borrow another store nor at a configuration of its work tree, a folder anywhere else.
function soundAt(path: string): Standing | undefined {
    if (
        path.endsWith('/.git/HEAD') ||
        path.endsWith('/.git/config') ||
        path.endsWith('/.git/packed-refs')
    ) {
        return file;
    }
    if (
        path.endsWith('/.git/objects/info/alternates') ||
        path.endsWith('/.git/commondir') ||
        path.endsWith('/.git/config.worktree')
    ) {
        return undefined;
    }
    return folder;
}

// value: a judge that finds a sound clone of the engine's user at every path but those it is told, each path its own
// real path but those it is told.
export function judging(
    told: Readonly<Record<string, Standing | undefined>> = {},
    reals: Readonly<Record<string, string>> = {},
): Judge {
    return {
        real: async (path) => await Promise.resolve(reals[path] ?? path),
        refused: ['/data', '/next'],
        stand: async (path) => await Promise.resolve(path in told ? told[path] : soundAt(path)),
        uid: 501,
    };
}

// value: that judge with the words of the files `texts` holds by their path in the clone's `.git` and the marks of the
// others, both as they stand when they are read.
export function reading(
    git: string,
    texts: Readonly<Record<string, string | undefined>>,
    marks: Readonly<Record<string, string | undefined>> = {},
): Judge {
    return {
        ...judging(),
        mark: async (path) => await Promise.resolve(marks[path.slice(git.length + 1)]),
        text: async (path) => await Promise.resolve(texts[path.slice(git.length + 1)]),
    };
}

const decoder = new TextDecoder();

// value: the kind git's store says of an object: the kind whose sum of the bytes is the name it is held at, or another
// object's, else, for bytes held at a name not theirs, the kind their shape says.
function kindOf(name: string, bytes: Uint8Array, held: ReadonlyMap<string, Uint8Array>): string {
    for (const kind of ['commit', 'tree', 'blob']) {
        const [own] = stored(kind, bytes);
        if (own === name || held.get(own) === bytes) {
            return kind;
        }
    }
    const text = decoder.decode(bytes.subarray(0, 7));
    if (text.startsWith('tree ') || text.startsWith('parent ')) {
        return 'commit';
    }
    return bytes.includes(0) ? 'tree' : 'blob';
}

function joinedBytes(parts: readonly Uint8Array[]): Uint8Array {
    const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

// value: what `git cat-file --batch` says of each name it reads: the object's name, kind and size on a line, its bytes
// and a line's end; `missing` for a name it holds nothing at.
function answerOf(name: string, held: ReadonlyMap<string, Uint8Array>): Uint8Array {
    const bytes = held.get(name);
    if (bytes === undefined) {
        return encoder.encode(`${name} missing\n`);
    }
    const kind = kindOf(name, bytes, held);
    return joinedBytes([
        encoder.encode(`${name} ${kind} ${String(bytes.length)}\n`),
        bytes,
        encoder.encode('\n'),
    ]);
}

// value: a run of `git cat-file --batch` talked with: each line its talk writes read as a name, every name of a write
// answered in one chunk, until the talk answers none; each name read is kept in `asked`.
function batched(command: Command, held: ReadonlyMap<string, Uint8Array>, asked: string[]): Ran {
    const { talk } = command;
    if (talk === undefined) {
        return { errors: 'fatal: no input', exit: 128, output: '' };
    }
    let written: Uint8Array | undefined = talk.first;
    let left = '';
    for (let turn = 0; written !== undefined && turn < 10_000; turn += 1) {
        const lines = `${left}${decoder.decode(written)}`.split('\n');
        left = lines.pop() ?? '';
        const answers = lines.map((name) => {
            asked.push(name);
            return answerOf(name, held);
        });
        written = talk.next(joinedBytes(answers));
    }
    return { errors: '', exit: 0, output: '' };
}

// value: what a fake git is told beside its store: where it keeps each name `cat-file --batch` reads, and what its
// configuration says when it is read.
export type Answering = { readonly asked?: string[]; readonly config?: string };

// value: git that answers every run with what each verb would say of a clone at `head`, each object `cat-file` is asked
// its bytes in `held`, an object it does not hold a failure, and `cat-file --batch` talked with over the same store.
export function answering(
    held: ReadonlyMap<string, Uint8Array> = objects,
    told: Answering = {},
): Recorded {
    const asked = told.asked ?? [];
    return new Recorded({
        git: (command: Command): Ran => {
            const args = command.args ?? [];
            const verb = args.find((word) => (verbs as readonly string[]).includes(word));
            const named = args.at(-1) ?? '';
            if (verb === 'cat-file' && named === '--batch') {
                return batched(command, held, asked);
            }
            if (verb === 'cat-file') {
                const bytes = held.get(named);
                return bytes === undefined
                    ? { errors: `fatal: Not a valid object name ${named}`, exit: 128, output: '' }
                    : { bytes, errors: '', exit: 0, output: '' };
            }
            const output =
                verb === 'rev-parse'
                    ? `${head}\n`
                    : verb === 'config'
                      ? (told.config ?? 'remote.origin.url git@github.com:a/b.git\n')
                      : '';
            return { errors: '', exit: 0, output };
        },
    });
}
