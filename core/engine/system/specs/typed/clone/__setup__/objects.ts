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

// value: what stands at a path of a clone that is sound: its `HEAD` and its `config` files, nothing at the two files
// that borrow another store, a folder anywhere else.
function soundAt(path: string): Standing | undefined {
    if (path.endsWith('/.git/HEAD') || path.endsWith('/.git/config')) {
        return file;
    }
    if (path.endsWith('/.git/objects/info/alternates') || path.endsWith('/.git/commondir')) {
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

// value: git that answers every run with what each verb would say of a clone at `head`, each object `cat-file` is asked
// its bytes in `held`, an object it does not hold a failure.
export function answering(held: ReadonlyMap<string, Uint8Array> = objects): Recorded {
    return new Recorded({
        git: (command: Command): Ran => {
            const args = command.args ?? [];
            const verb = args.find((word) => (verbs as readonly string[]).includes(word));
            const named = args.at(-1) ?? '';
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
                      ? 'git@github.com:a/b.git\n'
                      : '';
            return { errors: '', exit: 0, output };
        },
    });
}
