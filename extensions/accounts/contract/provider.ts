import { defineKind, strict, wire } from '@spwn/core/extension';
import type { Kind } from '@spwn/core/extension';

// value: the kind of store entry this extension owns. A provider is added as one entry, with no code and no rebuild.
export const kind = 'sign-in';

// value: how `who` says a state that is not a sign-in: the status it exits with, and the words it prints then, when
// that status alone says more than one thing.
export const mark = wire.document('', {
    exit: wire.integer(),
    says: wire.sometimes(wire.text()),
});

// value: how `who` says that someone is signed in: the status it exits with, and what it must print then, which is the
// account itself or words of its own. An exit alone says nothing of who is signed in, so a mark of neither is refused.
export const proof = wire.document('', {
    account: wire.sometimes(wire.bool()),
    exit: wire.integer(),
    says: wire.sometimes(wire.text()),
});

const pages = wire.list(wire.text());
const code = wire.document('', { after: wire.text(), shape: wire.text() });

// value: what a sign-in asks of a person while its program waits, the only words of it they are ever shown. `pages` are
// the addresses it may send them to, each with what is below it; with a `code`, the words said before it and its shape,
// an `X` for each letter or digit, whatever the capitals of the words, the page shown is the first of them, as written here. `besides` are addresses its
// program names on its way that are no page to open. `uncopied` is the flag that keeps its program from copying the
// code to the clipboard of the machine, given where the program's own help names it. `lasts` is how many seconds a person has before it is over.
export const asks = wire.document('', {
    besides: wire.sometimes(pages),
    code: wire.sometimes(code),
    lasts: wire.integer(),
    pages,
    uncopied: wire.sometimes(wire.text()),
});

// value: one service a machine can be signed in to, as its entry declares it: the three commands of the provider's
// own program, run on the machine. How `who` says that someone is signed in, that nobody is, and that a sign-in is there
// and no longer works, are its marks; a program that never says the last has none for it. `asks` is what the sign-in
// shows a person while it waits for them. `terminal` marks one that asks questions instead: it is opened in a terminal of
// the machine and answered there, and is offered on a machine Spwn runs, never on This Mac.
export const provider = wire.document('', {
    name: wire.text(),
    label: wire.text(),
    who: wire.list(wire.text()),
    'signed-in': proof,
    'signed-out': mark,
    expired: wire.sometimes(mark),
    terminal: wire.sometimes(wire.bool()),
    'sign-in': wire.list(wire.text()),
    asks: wire.sometimes(asks),
    'sign-out': wire.list(wire.text()),
});

function readProvider(raw: string) {
    return strict(raw, provider);
}

export type Provider = ReturnType<typeof readProvider>;

// invariant: an entry whose `signed-in` names neither the account nor words of its program would call any exit a proof, so
// it is refused as one that has no mark at all is.
export function providersOf(shipped: ReadonlyMap<string, Uint8Array>): Kind {
    const read = defineKind({ document: provider, name: kind, shipped });
    return {
        ...read,
        accepts: (raw) => {
            const refused = read.accepts(raw);
            if (refused !== undefined) {
                return refused;
            }
            const { account = false, says = '' } = readProvider(raw)['signed-in'];
            return account || says !== ''
                ? undefined
                : new Error('signed-in names neither the account nor words its program prints');
        },
    };
}
