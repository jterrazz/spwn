import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the histories every part keeps, one per machine: a document added last, past what the history keeps the
// oldest forgotten, and the documents read back, the oldest first.
export type Histories = {
    readonly append: (
        context: Context,
        history: string,
        machine: string,
        document: string,
        keeps: number,
    ) => Promise<void>;
    readonly read: (
        context: Context,
        history: string,
        machine: string,
    ) => Promise<readonly string[]>;
};
