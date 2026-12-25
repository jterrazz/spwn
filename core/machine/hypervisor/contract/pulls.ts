import type { Context } from '../../../kernel/confirmation/context.ts';

// value: an image a hypervisor keeps as it came from a registry: its source, pinned by its digest, the megabytes it
// takes on this Mac, left out when it cannot be read, and whether Spwn is proved to have fetched it. `guests` are the
// ones whose disk shares its blocks, or cannot be told from one that does, left out when its own disk tells nothing.
// `folder` is the one it is kept in, from the home, for who takes away by hand what Spwn never deletes.
export type Pulled = {
    readonly folder: string;
    readonly guests?: readonly string[];
    readonly ours: boolean;
    readonly source: string;
    readonly taken?: number;
};

// value: the images kept as they came from a registry, and what frees one, which answers whether it went.
// invariant: only an image Spwn is proved to have fetched is ever freed, and only while the caller still says that
// nothing uses it: both are read again right before it goes.
export type Pulls = {
    readonly free: (
        context: Context,
        source: string,
        unused: () => Promise<boolean>,
    ) => Promise<boolean>;
    readonly list: (context: Context) => Promise<readonly Pulled[]>;
};
