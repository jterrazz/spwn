import { wire } from '@spwn/core/extension';

// value: the kind of store entry this extension owns. A provider is added as one entry, with no code and no rebuild.
export const kind = 'sign-in';

// value: how `who` says a state that is not a sign-in: the status it exits with, and the words it prints then, when
// that status alone says more than one thing.
export const mark = wire.document('', {
    exit: wire.integer(),
    says: wire.sometimes(wire.text()),
});

// value: one service a machine can be signed in to, as its entry declares it: the three commands of the provider's
// own program, run on the machine. `who` prints the account and exits 0 when someone is signed in; how it says that
// nobody is, and that a sign-in is there and no longer works, are its two marks; a program that never says the second
// has no mark for it. `signed-in` marks a program whose exit 0 is not enough: it must print these words too, or it is
// left unread. `terminal` marks a sign-in that asks a person questions: it is opened in a terminal of the
// machine and answered there, and is offered on a machine Spwn runs, never on This Mac.
export const provider = wire.document('', {
    name: wire.text(),
    label: wire.text(),
    who: wire.list(wire.text()),
    'signed-in': wire.sometimes(mark),
    'signed-out': mark,
    expired: wire.sometimes(mark),
    terminal: wire.sometimes(wire.bool()),
    'sign-in': wire.list(wire.text()),
    'sign-out': wire.list(wire.text()),
});
