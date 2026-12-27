import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Checked } from '../../../composition.ts';

const folder = join(import.meta.dir, '../../../../../../../store/machines/plugins');

const encoder = new TextEncoder();

// value: the Library of the proofs: every plugin of the store as its file says it, by its `@spwn/` name, and the
// plugins given beside them, each by its name and its file's text.
export function library(
    beside: Readonly<Record<string, string>> = {},
): Required<Pick<Checked, 'plugin' | 'plugins'>> {
    const store = readdirSync(folder)
        .filter((name) => name.endsWith('.yaml'))
        .map((name) => `@spwn/${name.slice(0, -'.yaml'.length)}`);
    return {
        plugin: async (_context, name) => {
            const given = beside[name];
            if (given !== undefined) {
                return await Promise.resolve([encoder.encode(given), true] as const);
            }
            const held = store.includes(name);
            const file = join(folder, `${name.slice('@spwn/'.length)}.yaml`);
            return [held ? readFileSync(file) : new Uint8Array(), held] as const;
        },
        plugins: async () => await Promise.resolve([...store, ...Object.keys(beside)].toSorted()),
    };
}

// value: what the file dev follows expects of its checks, as the engine reads it; none for a machine that follows no
// file.
export function expecting(
    checks: Readonly<Record<string, string>> | undefined,
): NonNullable<Checked['declared']> {
    return async (_context, _machine, key) =>
        await Promise.resolve(
            checks === undefined
                ? (['', '', false] as const)
                : (['dev.yaml', key === 'checks' ? JSON.stringify(checks) : '', true] as const),
        );
}
