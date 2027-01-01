import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: what one command run in a machine printed on each stream, and the status it ended with: its output as the
// bytes it wrote, since a file read is carried on it.
export type Said = { readonly errors: string; readonly exit: number; readonly output: Uint8Array };

// value: a machine's own sshd, dialed under the host key pinned for it.
export type Shell = {
    // invariant: the command is its words, each read as one word in the machine and never by a shell of this Mac,
    // handed input on its stdin, whole or in parts whose own failure is thrown as it is; a command that ran and failed
    // is an answer with its status, a throw is one that could not run.
    readonly run: (
        context: Context,
        words: readonly string[],
        input?: AsyncIterable<Uint8Array> | Uint8Array,
    ) => Promise<Said>;
    readonly close: () => Promise<void>;
};

// value: the way into the machines of this Mac: the print of the host key pinned for one on this Mac, empty when none
// is, and a dial of its sshd that the key of that print alone may answer.
export type Guests = {
    readonly pinned: (context: Context, name: string) => Promise<string>;
    readonly dial: (context: Context, name: string, fingerprint: string) => Promise<Shell>;
};

// value: the dial of a guest's own sshd at an address, as `admin`, answered only by the host key of the print handed,
// what it is for, a command when nothing is said, and the machine the time it takes is kept by, which its host key
// does not say: two made from one older image may share it.
export type Brings = 'command' | 'door';
export type Reach = (
    context: Context,
    address: string,
    fingerprint: string,
    what?: { readonly brings?: Brings | undefined; readonly machine?: string },
) => Promise<Shell>;
