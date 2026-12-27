import { cell, plain } from '../ui/view.ts';
import type { View } from '../ui/view.ts';
import { list, text, yes } from './read.ts';

// value: what an import read and wrote, as `plugins import` says it: the machine, the two files, the managers read and
// those the machine lacks first, then the plugins of the Library the machine holds, one a plan brings by itself said
// so, then what is left to sort.
export function imported(document: unknown): View {
    const [draft = '', toSort = ''] = list(document, 'files').map(String);
    const known = list(document, 'plugins').map((one) => [
        cell(text(one, 'plugin'), 'strong'),
        plain(text(one, 'manager')),
        plain(list(one, 'packages').map(String).join(', ')),
        cell(yes(one, 'brought') ? 'brought by a plan, not in the draft' : '', 'muted'),
    ]);
    const unsorted = list(document, 'unsorted').map((one) => [
        cell(text(one, 'package'), 'strong'),
        plain(text(one, 'manager')),
        cell(text(one, 'version'), 'muted'),
    ]);
    return {
        blocks: [
            {
                fields: [
                    { label: 'machine', value: cell(text(document, 'machine'), 'strong') },
                    { label: 'draft', value: plain(draft) },
                    { label: 'to sort', value: plain(toSort) },
                    {
                        label: 'read',
                        value: plain(list(document, 'managers').map(String).join(', ')),
                    },
                    {
                        label: 'absent',
                        value: plain(list(document, 'absent').map(String).join(', ')),
                    },
                ],
                kind: 'fields',
            },
            { columns: ['plugin', 'held by', 'as', ''], kind: 'table', rows: known },
            { columns: ['to sort', 'held by', 'version'], kind: 'table', rows: unsorted },
        ],
    };
}
