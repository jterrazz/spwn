import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

import { memoryDumped } from './memorydb.ts';

// invariant: the one list of the files whose oracle bytes vary run to run, each with the lines the oracle writes in some
// runs alone, as three oracle runs showed (plan amendment 122 (b), `toolkit/t0/core-2d-4c-proof.txt`). Such a file is
// compared by its kinds of lines, the distinct lines as summed, never by their order or their count, less the lines
// listed; a file outside the list is compared by its bytes, and a line the list does not write is a kind like any other.
const byKinds: ReadonlyMap<string, readonly string[]> = new Map([
    [
        '.local/state/spwn-next/logs/engine.log',
        [
            "<time>\tengine\textension.refused: the owner's ssh files, as the engine opens: context canceled",
        ],
    ],
]);

// invariant: the port's log says every call it answered, with its target, its milliseconds and its slowest child, where
// the oracle's says only a call refused, by its code alone (`The engine's log` of divergences.md): a line of a call
// answered is no line of the oracle's, and a call refused is read by its name and its code, less what the port adds.
function unvarying(path: string, text: string): string {
    if (path.endsWith('engine.log')) {
        return text
            .replaceAll(/^\d{4}-\d\d-\d\dT[\d:]+Z/gmu, '<time>')
            .replaceAll(/^<time>\t[^\t\n]*\t\S+ answered[^\n]*\n/gmu, '')
            .replaceAll(/(?: on [^\n]*?)? in \d+ ms(?:, slowest child [^\n]*? \d+ ms)?$/gmu, '')
            .replaceAll(/pid \d+/gu, 'pid <pid>');
    }
    return path.endsWith('.lock') && /^\d+\n?$/u.test(text) ? '<pid>' : text;
}

function kinds(text: string, varying: readonly string[]): string {
    const lines = text.split('\n').filter((line) => line !== '' && !varying.includes(line));
    return [...new Set(lines)].toSorted().join('\n');
}

// value: a file as the proof sums it: its home written `own`, then what no engine repeats written `<time>` or `<pid>`,
// then, for a file of `byKinds`, its kinds of lines alone.
export function summed(path: string, home: string, own: string): string {
    if (path.endsWith('memory.db')) {
        return memoryDumped(path);
    }
    const text = unvarying(path, readFileSync(path).toString('latin1').replaceAll(home, own));
    const varying = byKinds.get(relative(home, path));
    return varying === undefined ? text : kinds(text, varying);
}
