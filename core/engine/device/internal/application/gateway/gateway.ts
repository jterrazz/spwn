import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Head } from '../../domain/book.ts';

// value: this Mac's device key, as its Secure Enclave holds it: the public line, and a signature of the SHA-256 of a
// message, in ASN.1. The private half never leaves it. `kept` answers the key this Mac holds, none when it holds none
// yet, and never makes one; `public` makes it the first time, and `make` too, answering
// whether this asking made it: of several at once, in one process or two, one alone did. A Mac that can hold no key answers `device.no-key`.
export type Key = {
    readonly kept: (context: Context) => Promise<string | undefined>;
    readonly make: (context: Context) => Promise<boolean>;
    readonly public: (context: Context) => Promise<string>;
    readonly sign: (context: Context, message: Uint8Array) => Promise<Uint8Array>;
};

// value: what the owner answered at this Mac when asked to let a device in.
export type Answer = 'absent' | 'accepted' | 'declined';

export const accepted: Answer = 'accepted';
export const declined: Answer = 'declined';
export const absent: Answer = 'absent';

// value: the one way to ask the owner at this Mac, every time, never riding an earlier answer: the reason says the
// device by its name and its key's fingerprint.
export type Presence = {
    readonly ask: (context: Context, reason: string) => Promise<Answer>;
};

// value: where the head of the book is kept, apart from the book: the login keychain, an item of its own and never a
// secret of the vault. A locked keychain is an error, never no head.
export type Anchor = {
    readonly read: (context: Context) => Promise<readonly [head: Head, kept: boolean]>;
    readonly write: (context: Context, head: Head) => Promise<void>;
};

export type Clock = {
    readonly now: () => Date;
};
