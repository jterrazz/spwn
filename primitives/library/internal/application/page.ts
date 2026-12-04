import { document, named, strict, table, text } from '@spwn/core/extension';
import type { Document } from '@spwn/core/extension';
import type { Router } from '@spwn/core/kernel/call/call';
import { ask } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { tree } from '../../contract/documents.ts';
import { list } from '../../contract/library.ts';

// value: the page the Library is read as, once for the whole Machine space (QA-REAL part 3, R6): every file of every
// source, yours first, then what Spwn ships, then each shared source, as `library list` answers them; the page asks the
// Library as any brick asks another, and offers no act.
export const libraryPage = {
    answer: async (context: Context, peers: Router) =>
        await ask(context, peers, list, { kind: '', source: '' }),
    blocks: (answer: string): Document => {
        const read = strict(answer, tree);
        const rows = read.sources.flatMap((source) =>
            source.kinds.flatMap((kind) =>
                kind.files.map((file) => [
                    named({ label: file.name, mark: 'shapes' }),
                    text({ quiet: true, text: kind.kind }),
                    text({ quiet: true, text: source.source }),
                    text({ quiet: true, text: file.summary }),
                ]),
            ),
        );
        return document({
            blocks: [
                table({
                    columns: ['Name', 'Kind', 'Source', 'What it is'],
                    none: 'The Library holds nothing yet.',
                    rows,
                    title: 'Library',
                }),
            ],
            says: 'Yours, what Spwn ships, and each shared source',
        });
    },
    group: '',
    id: 'library',
    mark: 'shapes',
    order: 2,
    pattern: 'table',
    space: 'machine',
    title: 'Library',
};
