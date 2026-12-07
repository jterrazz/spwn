import { marshal } from '@spwn/core/kernel/call/json';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { oracle } from './oracle.ts';
import { frozenAt } from './sum.ts';

// value: the folder of the store's plugins, from the root as from the oracle's module.
const plugins = 'store/plugins';

// value: what both engines are told for a show of a plugin added after the freeze, in place of either answer.
const added = 'a plugin of the store added after the oracle was frozen';

// value: one file of the store at the frozen commit: its path from the root and the sha1 git names its bytes by.
export type Frozen = { readonly blob: string; readonly path: string };

// value: the name git gives a file's bytes, the sha1 of its blob.
export function gitBlob(bytes: Uint8Array): string {
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

// invariant: the oracle's store is `store/plugins` as git holds it at the frozen commit, every file of it with its
// blob, and nothing else: `make oracle-shared` copies that set alone into the oracle, so a plugin added after the
// freeze is no file the oracle embeds. A clone without the frozen commit has no oracle store and is refused.
export function frozenStore(root: string): readonly Frozen[] {
    const listed = Bun.spawnSync(['git', 'ls-tree', '-r', '-z', frozenAt, '--', `${plugins}/`], {
        cwd: root,
    });
    const files = listed.stdout
        .toString()
        .split('\0')
        .filter((one) => one !== '')
        .map((one) => {
            const [head = '', path = ''] = one.split('\t');
            return { blob: head.split(' ')[2] ?? '', path };
        });
    if (listed.exitCode !== 0 || files.length === 0) {
        throw new Error(
            `the store at the frozen commit ${frozenAt} was not read: ${listed.stderr.toString()}`,
        );
    }
    return files;
}

// value: the plugins a listing of paths holds: each manifest `store/plugins/<name>.yaml` at the top of the store.
export function pluginsOf(paths: readonly string[]): ReadonlySet<string> {
    return new Set(
        paths.flatMap((path) => {
            const name = /^store\/plugins\/(?<name>[^/]+)\.yaml$/u.exec(path)?.groups?.name;
            return name === undefined ? [] : [name];
        }),
    );
}

// value: the plugins of the root's store that the frozen store does not hold.
export function addedOf(now: readonly string[], frozen: readonly string[]): ReadonlySet<string> {
    const kept = pluginsOf(frozen);
    return new Set([...pluginsOf(now)].filter((name) => !kept.has(name)));
}

// value: the plugins added to the root's store after the oracle was frozen.
export function addedPlugins(root: string): ReadonlySet<string> {
    return addedOf(
        readdirSync(join(root, plugins)).map((name) => `${plugins}/${name}`),
        frozenStore(root).map((one) => one.path),
    );
}

// value: the blob of the bytes the oracle embeds for a path of the store: the file git keeps at that path under the
// oracle's module when it keeps one, the frozen bytes of a file the port changed, else the root's file at that path.
export function keptBlob(root: string): (path: string) => string | undefined {
    const tracked = new Set(
        Bun.spawnSync(['git', 'ls-files', '-z', '--', `${oracle}/${plugins}`], { cwd: root })
            .stdout.toString()
            .split('\0'),
    );
    return (path) => {
        const file = tracked.has(`${oracle}/${path}`) ? join(root, oracle, path) : join(root, path);
        return existsSync(file) ? gitBlob(readFileSync(file)) : undefined;
    };
}

// invariant: every file of the oracle's store is embedded at its frozen bytes: a file the port changed or removed at
// the root is kept at its frozen bytes under the oracle's module, or the oracle is no longer the Go it was frozen as.
export function unfrozen(
    frozen: readonly Frozen[],
    kept: (path: string) => string | undefined,
): readonly string[] {
    return frozen
        .filter((one) => kept(one.path) !== one.blob)
        .map(
            (one) =>
                `${one.path} is not the oracle store at its frozen commit: keep its frozen bytes at ${oracle}/${one.path}`,
        );
}

function read(text: string): Record<string, unknown> | undefined {
    try {
        const parsed: unknown = JSON.parse(text);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? Object.fromEntries(Object.entries(parsed))
            : undefined;
    } catch {
        return undefined;
    }
}

function fieldOf(of: unknown, key: string): unknown {
    return typeof of === 'object' && of !== null && !Array.isArray(of)
        ? Object.entries(of).find(([name]) => name === key)?.[1]
        : undefined;
}

function textOf(of: unknown, key: string): string {
    const value = fieldOf(of, key);
    return typeof value === 'string' ? value : '';
}

function withoutAdded(kind: unknown, gone: ReadonlySet<string>): unknown {
    const files = fieldOf(kind, 'files');
    return textOf(kind, 'kind') === 'plugin' && Array.isArray(files)
        ? {
              ...read(JSON.stringify(kind)),
              files: files.filter((file) => !gone.has(textOf(file, 'name'))),
          }
        : kind;
}

function sourceWithoutAdded(source: unknown, gone: ReadonlySet<string>): unknown {
    const kinds = fieldOf(source, 'kinds');
    return textOf(source, 'source') === 'spwn' && Array.isArray(kinds)
        ? {
              ...read(JSON.stringify(source)),
              kinds: kinds.map((kind) => withoutAdded(kind, gone)),
          }
        : source;
}

// invariant: a plugin added to the store after the oracle was frozen is no plugin of the oracle (plan amendment 197):
// both engines' answers to `library.list` are read without it among the plugins of the source `spwn`, and to a
// `library.show` of it, by its full name or its bare one, as one answer that says so; every other answer, and one
// that names no added plugin, is compared as the engine told it.
export function storeOut(line: string, told: string, gone: ReadonlySet<string>): string {
    const asked = read(line);
    const call = textOf(asked, 'call');
    if (gone.size === 0 || (call !== 'library.list' && call !== 'library.show')) {
        return told;
    }
    if (call === 'library.show') {
        const name = textOf(fieldOf(asked, 'input'), 'name').replace(/^@spwn\//u, '');
        return gone.has(name) ? `${marshal({ answer: added })}\n` : told;
    }
    const document = read(told);
    const answer = read(JSON.stringify(document?.answer ?? null));
    const sources = fieldOf(answer, 'sources');
    if (document === undefined || answer === undefined || !Array.isArray(sources)) {
        return told;
    }
    const names = new Set([...gone].map((name) => `@spwn/${name}`));
    const kept = sources.map((source) => sourceWithoutAdded(source, names));
    return JSON.stringify(kept) === JSON.stringify(sources)
        ? told
        : `${marshal({ ...document, answer: { ...answer, sources: kept } })}\n`;
}
