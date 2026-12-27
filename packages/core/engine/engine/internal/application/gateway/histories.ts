import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: where one history of one machine is kept: the store of the history, and the machine.
export type Place = { readonly history: string; readonly machine: string };

// value: the histories every part keeps, one per machine: a document added last, past what the history keeps the
// oldest forgotten, and the last documents it keeps read back, the oldest first.
export type Histories = {
    readonly append: (
        context: Context,
        at: Place,
        document: string,
        keeps: number,
    ) => Promise<void>;
    readonly read: (context: Context, at: Place, keeps: number) => Promise<readonly string[]>;
};
