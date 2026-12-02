import { readFileSync } from 'node:fs';

import { memoryDumped } from './memorydb.ts';

function unvarying(path: string, text: string): string {
    if (path.endsWith('engine.log')) {
        return text
            .replaceAll(/^\d{4}-\d\d-\d\dT[\d:]+Z/gmu, '<time>')
            .replaceAll(/pid \d+/gu, 'pid <pid>');
    }
    return path.endsWith('.lock') && /^\d+\n?$/u.test(text) ? '<pid>' : text;
}

// value: a file as the proof sums it: its home written `own`, then what no engine repeats written `<time>` or `<pid>`.
export function summed(path: string, home: string, own: string): string {
    return path.endsWith('memory.db')
        ? memoryDumped(path)
        : unvarying(path, readFileSync(path).toString('latin1').replaceAll(home, own));
}
