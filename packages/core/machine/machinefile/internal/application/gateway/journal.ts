import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: what keeps one line for a night that ended without all its work: its call and its failure.
export type Journal = {
    readonly keep: (
        context: Context,
        name: string,
        ended: unknown,
        detail: { readonly actor: 'upkeep' },
    ) => Promise<void>;
};
