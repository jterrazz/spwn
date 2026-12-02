import { Database } from 'bun:sqlite';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { unclockedRow } from './stores.ts';

function text(value: unknown): unknown {
    return value instanceof Uint8Array ? new TextDecoder('latin1').decode(value) : value;
}

// value: a memory database as the proof sums it: each table by name, its rows sorted, each row as JSON with the times
// of the memory's own rows written `<time>`, read from a copy so the engine's home gains no `-wal` or `-shm`.
export function memoryDumped(path: string): string {
    const folder = mkdtempSync(join(tmpdir(), 'memorydump-'));
    copyFileSync(path, join(folder, 'memory.db'));
    const base = new Database(join(folder, 'memory.db'), { readonly: true });
    try {
        const tables = base
            .query<{ name: string }, []>(
                "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name",
            )
            .all();
        return tables
            .map(({ name }) => {
                const rows = base
                    .query<Record<string, unknown>, []>(`SELECT * FROM "${name}"`)
                    .all()
                    .map((row) => {
                        const read = Object.fromEntries(
                            Object.entries(row).map(([column, value]) => [column, text(value)]),
                        );
                        return JSON.stringify(
                            name === 'row'
                                ? {
                                      ...read,
                                      ...unclockedRow(
                                          String(read.store),
                                          String(read.key),
                                          String(read.document),
                                      ),
                                  }
                                : read,
                        );
                    })
                    .toSorted();
                return `${name}\n${rows.join('\n')}`;
            })
            .join('\n');
    } finally {
        base.close();
        rmSync(folder, { force: true, recursive: true });
    }
}
