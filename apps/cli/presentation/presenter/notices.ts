import { actEnded, needsLeft, newNeed } from '@spwn/core/engine/engine/contract/notices';

import { cell, plain } from '../ui/view.ts';
import type { Mark, View } from '../ui/view.ts';
import { text } from './read.ts';

// value: the mark each kind of notice is drawn with: an act that ended and needs that left are news, a need asks for
// the owner.
const kinds: Readonly<Record<string, Mark>> = {
    [actEnded]: 'fine',
    [needsLeft]: 'fine',
    [newNeed]: 'degraded',
};

// value: one notice of `engine.notices`, as a terminal that watches it draws it: its kind, its title and its line, as
// the engine wrote them.
export function noticed(document: unknown): View {
    const kind = text(document, 'kind');
    return {
        blocks: [
            {
                columns: ['kind', 'title', 'body'],
                kind: 'table',
                rows: [
                    [
                        cell(kind, '', kinds[kind] ?? ''),
                        cell(text(document, 'title'), 'strong'),
                        plain(text(document, 'body')),
                    ],
                ],
            },
        ],
    };
}
