import { inertOutput } from '@spwn/core/kernel/secret/screen';

import { cell, plain } from '../ui/view.ts';
import type { Mark, View } from '../ui/view.ts';
import { list, text } from './read.ts';

// value: the mark each outcome of an act is drawn with, by the words the journal writes it in.
const outcomes: Readonly<Record<string, Mark>> = {
    done: 'fine',
    failed: 'broken',
    refused: 'degraded',
};

// invariant: an empty journal says so, and never prints nothing.
export function shown(document: unknown): View {
    const lines = list(document, 'lines').map((line) => {
        const outcome = text(line, 'outcome');
        return [
            plain(text(line, 'at')),
            // value: an act asked by a machine, in words that name it.
            cell(text(line, 'says') || text(line, 'call'), 'strong'),
            cell(outcome, '', outcomes[outcome] ?? ''),
            plain(text(line, 'failure')),
            plain(inertOutput(text(line, 'output'))),
        ];
    });
    const damaged = list(document, 'damaged').map((key) => [
        cell(typeof key === 'string' ? key : '', '', 'broken'),
    ]);
    return {
        blocks: [
            lines.length === 0
                ? { kind: 'lines', lines: [cell('the journal holds no line yet', 'muted')] }
                : {
                      columns: ['at', 'call', 'outcome', 'failure', 'output'],
                      kind: 'table',
                      rows: lines,
                  },
            { columns: ['damaged'], kind: 'table', rows: damaged },
        ],
    };
}
