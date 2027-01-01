import type { Rows } from './releases.ts';

const store = 'sources.followed';

function read(document: Uint8Array): Readonly<Record<string, unknown>> {
    try {
        const found: unknown = JSON.parse(
            new TextDecoder('utf-8', { fatal: true }).decode(document),
        );
        return typeof found === 'object' && found !== null ? { ...found } : {};
    } catch {
        return {};
    }
}

// value: the path of a folder of a clone, as v0.2.0 joined it: it took no `..`.
function below(clone: string, folder: string): string {
    const parts = `${clone}/${folder}`.split('/').filter((part) => part !== '' && part !== '.');
    return `/${parts.join('/')}`;
}

// invariant: a clone the owner kept becomes the folder its files were read below, and its address and its commit go.
// No path is looked at, so one whose folder is gone comes forward too, and each is written as the path v0.2.0 was
// given (`given`), which may pass a link or another case: its first read records its real path (`path`). Every other
// row stays byte for byte: an address, and a record no build wrote, which is never dropped.
export function opened(rows: Rows): void {
    for (const { document, key } of rows.list(store)) {
        const { clone, folder, kind, name } = read(document);
        if (typeof clone === 'string' && clone.startsWith('/') && typeof name === 'string') {
            const given = below(clone, typeof folder === 'string' ? folder : '');
            rows.put(store, key, new TextEncoder().encode(JSON.stringify({ kind, name, given })));
        }
    }
}
