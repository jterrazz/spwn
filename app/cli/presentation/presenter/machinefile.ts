import { cell, plain } from '../ui/view.ts';
import type { Fields, View } from '../ui/view.ts';
import { list, text } from './read.ts';

function where(document: unknown): Fields {
    return {
        fields: [
            { label: 'machine', value: cell(text(document, 'machine'), 'strong') },
            { label: 'file', value: plain(text(document, 'file')) },
            { label: 'plan', value: cell(text(document, 'digest'), 'muted') },
        ],
        kind: 'fields',
    };
}

export function plan(document: unknown): View {
    const rows = list(document, 'steps').map((step) => [
        cell(text(step, 'key'), 'strong'),
        plain(text(step, 'does')),
        cell(text(step, 'run'), 'muted'),
    ]);
    return { blocks: [where(document), { columns: ['key', 'does', 'runs'], kind: 'table', rows }] };
}

export function applied(document: unknown): View {
    const rows = list(document, 'steps').map((step) => [
        cell(text(step, 'key'), 'strong', 'fine'),
        plain(text(step, 'does')),
        cell(text(step, 'output'), 'muted'),
    ]);
    return { blocks: [where(document), { columns: ['key', 'done', 'said'], kind: 'table', rows }] };
}
