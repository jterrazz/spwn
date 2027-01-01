import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { open } from '@spwn/core/kernel/record/record';
import type { Shelf } from '@spwn/core/kernel/record/record';

import {
    askedDocument,
    askedLines,
    days,
    document,
    keeps,
    keptOf,
    lines,
    show,
    closed as words,
} from './contract/journal.ts';
import type { Detail, Line } from './contract/journal.ts';
import { AskedLines } from './internal/application/asked.ts';
import { Journal as Held } from './internal/application/journal.ts';

// value: the two stores a program lists in its memory for the journal, the closed lists of its wire, and the call its page
// reads with what that call answers.
export { done, refusedThen, show, shown } from './contract/journal.ts';
export type { Shown } from './contract/journal.ts';
export const stores = [lines, askedLines] as const;
export const closed = words;

// value: the journal as a program holds it: its calls, and what it hands every act that ended.
export type Journal = {
    readonly calls: readonly Handler[];
    // invariant: keep one act with its declared metadata and any screened manager output. One asked by a machine is that
    // machine's, whatever actor is handed with it.
    readonly keep: (
        context: Context,
        name: string,
        ended: unknown,
        detail?: Detail,
    ) => Promise<void>;
    readonly runs: (context: Context) => Promise<readonly Line[]>;
};

// invariant: the one place the journal meets its store; a program hands it the shelf of its memory and the clock it
// reads, and knows nothing else of it.
export function compose(shelf: Shelf, now: () => Date): Journal {
    const journal = new Held({
        asked: new AskedLines(open(askedLines, askedDocument, shelf)),
        book: open(lines, document, shelf),
        now,
    });
    return {
        calls: [
            bind(show, async (context, input) => await journal.show(context, input)),
            bind(keptOf, async () => await Promise.resolve({ lines: keeps, days })),
        ],
        runs: async (context) => await journal.runs(context),
        keep: async (context, name, ended, detail) => {
            await journal.keep(context, name, ended, detail);
        },
    };
}
