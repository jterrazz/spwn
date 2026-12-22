import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';

// value: this Mac's keychain, where the vault keeps each value under an item of its own, named by the program's own
// service and the item's name alone. A locked keychain is an error, never an empty item, to keep and open; it still
// lets an item go, as macOS deletes from a locked keychain. A keychain that is not there is an error to every act,
// never one that holds nothing. Forget takes away every item of the program's service together, those the book names
// and any other, says how many, and reaches no item of another service. Has
// says whether an item is there, and answers no value; a keychain that gives none is never asked it.
export type Keychain = {
    readonly available?: () => boolean;
    readonly has?: (context: Context, item: string) => Promise<boolean>;
    readonly drop: (context: Context, item: string) => Promise<void>;
    readonly forget: (context: Context) => Promise<number>;
    readonly keep: (context: Context, item: string, value: Value) => Promise<void>;
    readonly open: (context: Context, item: string) => Promise<Value>;
};

// value: the field this Mac shows its owner to type a value in, hidden as it is typed; the reason says the secret by
// its name. A value never comes from a call's input, so it is in no argument, no frame and no log.
export type Field = {
    readonly available: () => Promise<boolean>;
    readonly typed: (context: Context, reason: string) => Promise<Value>;
};

// value: this Mac's own sign-in to a service, as the service's own tool keeps it, read with nothing asked.
export type SignIns = {
    readonly available: (service: string) => boolean;
    readonly token: (context: Context, service: string) => Promise<Value>;
};

// value: what the owner answered at this Mac when asked to give a machine the use of a secret.
export type Answer = 'absent' | 'accepted' | 'declined';

export const accepted: Answer = 'accepted';
export const declined: Answer = 'declined';
export const absent: Answer = 'absent';

// value: the one way to ask the owner at this Mac, every time, never riding an earlier answer.
export type Presence = {
    readonly ask: (context: Context, reason: string) => Promise<Answer>;
};

export type Clock = {
    readonly now: () => Date;
};
