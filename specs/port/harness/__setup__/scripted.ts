import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Side, Told } from '../../__setup__/differential.ts';

// value: an engine that answers each line from a table, and the files a table says it left.
export function scripted(
    told: Readonly<Record<string, string>>,
    left: readonly string[] = [],
): Side {
    return {
        ask: async (line) => await Promise.resolve(told[line] ?? ''),
        end: async () => {
            await Promise.resolve();
        },
        left: () => left,
    };
}

export const none = { left: new Set<string>(), lines: new Map<string, Told>() };
export const status = '{"call":"engine.status","input":{}}';
export const unknown = '{"call":"no.such","input":{}}';
export const refusal = '{"failure":{"code":"call.unknown"}}\n';

// value: the folders a proof makes for its fixtures: `fixture` names a file `oracle.json` in a new one, `home` a new
// one alone, and `clean` removes every folder made.
export function folders(): {
    readonly clean: () => void;
    readonly fixture: () => string;
    readonly home: () => string;
} {
    const made: string[] = [];
    const home = (): string => {
        const folder = mkdtempSync(join(tmpdir(), 'port-harness-'));
        made.push(folder);
        return folder;
    };
    return {
        clean: () => {
            for (const folder of made) {
                rmSync(folder, { force: true, recursive: true });
            }
        },
        fixture: () => join(home(), 'oracle.json'),
        home,
    };
}
