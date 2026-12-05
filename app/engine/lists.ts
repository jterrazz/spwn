import { badge, document, named, strict, table, text } from '@spwn/core/extension';
import type { Badge, Document } from '@spwn/core/extension';
import type { Router } from '@spwn/core/kernel/call/call';
import { ask } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { done, refusedThen, show, shown } from '@spwn/primitives/journal';
import { list, tree } from '@spwn/primitives/library';

// value: the most lines the Journal's page draws, the newest.
const most = 200;

// value: what a row of the Journal says of how an act ended.
const ends: Readonly<Record<string, Badge>> = {
    [done]: badge({ text: 'Done', tone: 'ok' }),
    [refusedThen]: badge({ text: 'Refused', tone: 'warn' }),
};

// value: the page the journal is read as, once for the whole Machine space (QA-REAL part 3, R17): what the program
// did, one row per act, the newest first; the page asks the journal as any brick asks another, and offers no act.
export const journalPage = {
    answer: async (context: Context, peers: Router) =>
        await ask(context, peers, show, { since: '' }),
    blocks: (answer: string): Document => {
        const read = strict(answer, shown);
        const lines = read.lines.toReversed().slice(0, most);
        return document({
            blocks: [
                table({
                    columns: ['When', 'Act', 'Ended', 'Why'],
                    none: 'Nothing was done yet.',
                    rows: lines.map((line) => [
                        text({ quiet: true, text: line.at }),
                        text({ text: line.call }),
                        ends[line.outcome] ?? badge({ text: 'Failed', tone: 'bad' }),
                        text({ quiet: true, text: line.failure ?? '' }),
                    ]),
                    title: 'Journal',
                }),
            ],
            says: `What Spwn did, the newest first: ${String(read.lines.length)} acts kept`,
        });
    },
    group: '',
    id: 'journal',
    mark: 'checklist',
    order: 3,
    pattern: 'table',
    space: 'machine',
    title: 'Journal',
};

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
