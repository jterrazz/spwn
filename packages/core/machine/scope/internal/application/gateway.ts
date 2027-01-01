import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Granted } from '../../contract/scope.ts';

// value: a machine as its record says it: the creation of the machine that made it, empty for its owner's, its
// creation, its id, its name, and the identity of the disk Spwn made for it, empty for a record that kept none.
export type Made = {
    readonly by: string;
    readonly creation: string;
    readonly disk: string;
    readonly id: string;
    readonly name: string;
};

// value: what the keys are handed: the machine of a name, none when no record names it, the identity of the disk that
// stands under an id now, empty when it cannot be read, whether two identities are of one disk, and the clock.
export type Fleet = {
    readonly disk: (context: Context, id: string) => Promise<string>;
    readonly find: (context: Context, name: string) => Promise<Made | undefined>;
    readonly now: () => Date;
    readonly same: (kept: string, now: string) => boolean;
};

// value: a row as it is read: what it holds, or that it cannot be read.
export type Held = { readonly damaged: boolean; readonly granted: Granted | undefined };

export type Rows = {
    readonly drop: (context: Context, creation: string) => Promise<void>;
    readonly read: (context: Context, creation: string) => Promise<Held>;
    readonly write: (context: Context, granted: Granted) => Promise<void>;
};
