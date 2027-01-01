import { badge, document, strict, table, text } from '@spwn/core/extension';
import type { Badge, Document } from '@spwn/core/extension';
import type { Router } from '@spwn/core/kernel/call/call';
import { ask } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { inertOutput } from '@spwn/core/kernel/secret/screen';
import { done, refusedThen, show, shown } from '@spwn/primitives/journal';
import type { Shown } from '@spwn/primitives/journal';

// value: the most lines the Journal's page draws, the newest, and the most of machines beside them.
const most = 200;
const mostOfMachines = 100;

type Lines = Shown['lines'];

// invariant: lines of machines take no room of the others, and all are drawn by time, the newest first.
function drawn(lines: Lines): Lines {
    const isOfMachine = ({ actor }: Lines[number]): boolean => actor === 'machine';
    const kept = new Set([
        ...lines.filter((line) => !isOfMachine(line)).slice(-most),
        ...lines.filter(isOfMachine).slice(-mostOfMachines),
    ]);
    return lines.filter((line) => kept.has(line)).toReversed();
}

// value: what a row of the Journal says of how an act ended.
const ends: Readonly<Record<string, Badge>> = {
    [done]: badge({ text: 'Done', tone: 'ok' }),
    [refusedThen]: badge({ text: 'Refused', tone: 'warn' }),
};

// value: the page the journal is read as, once for the whole program: what the program did, one row per act, the
// newest first; the page asks the journal as any brick asks another, and offers no act.
export const journalPage = {
    answer: async (context: Context, peers: Router) =>
        await ask(context, peers, show, { since: '' }),
    blocks: (answer: string): Document => {
        const read = strict(answer, shown);
        const lines = drawn(read.lines);
        return document({
            blocks: [
                table({
                    columns: ['When', 'Act', 'Ended', 'Why'],
                    none: 'Nothing was done yet.',
                    rows: lines.map((line) => [
                        text({ quiet: true, text: line.at }),
                        text({ text: line.says ?? line.call }),
                        ends[line.outcome] ?? badge({ text: 'Failed', tone: 'bad' }),
                        text({
                            quiet: true,
                            text: [line.failure, inertOutput(line.output ?? '')]
                                .filter(Boolean)
                                .join('\n'),
                        }),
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
    title: 'Journal',
};
