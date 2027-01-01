import { changed, failed, Mode, notFound, refused, wire } from '@spwn/core/extension';

// value: one sign-in a machine is offered, who is signed in to it, when it is unread, why, and `terminal` when a
// person can sign it in now at a terminal of the machine: its entry says so, and it is signed out or expired; the field
// is left out for any other. `absent` when it is unread because the service's program is not on the machine.
export const account = wire.document('', {
    provider: wire.text(),
    label: wire.text(),
    state: wire.text(),
    who: wire.text(),
    why: wire.sometimes(wire.text()),
    terminal: wire.sometimes(wire.bool()),
    absent: wire.sometimes(wire.bool()),
});

// value: every sign-in a machine is offered, and when the reading began, by the engine's clock.
export const signIns = wire.document('', {
    machine: wire.text(),
    signins: wire.list(account),
    at: wire.sometimes(wire.text()),
});

const words = wire.list(wire.text());

// value: a sign-in that is over: the service, and who it reads as signed in, when it says so. One held at a terminal has
// not begun yet: it answers the words of its entry, which the command line opens on the machine at the terminal of the
// person who asked. Nothing a provider's program printed is ever in it.
export const started = wire.document('', {
    machine: wire.text(),
    provider: wire.text(),
    label: wire.text(),
    who: wire.sometimes(wire.text()),
    session: wire.sometimes(words),
});

export const signedOut = wire.document('', {
    machine: wire.text(),
    provider: wire.text(),
});

const serviceInput = {
    service: { help: 'the service, as accounts list names it', how: 'argument' },
} as const;

const listInput = {
    service: { held: 'optional', help: 'read just this service by its name', how: 'flag' },
} as const;

const signInInput = {
    ...serviceInput,
    attended: {
        help: 'a person is at this terminal to answer the service; the command line says it by itself',
        how: 'switch',
    },
} as const;

export const noProvider = new Mode({
    code: 'accounts.no-provider',
    repair: 'run `spwn accounts list --on <machine>` to see the available services',
    type: notFound,
    when: 'no entry of the store offers a sign-in under that name',
});

export const alreadySignedIn = new Mode({
    code: 'accounts.already-signed-in',
    repair: 'nothing to do, or sign out first with `spwn accounts sign-out`',
    type: refused,
    when: 'somebody is signed in to this provider already',
});

export const notSignedIn = new Mode({
    code: 'accounts.not-signed-in',
    repair: 'nothing to do: `spwn accounts list --on <machine>` shows it signed out',
    type: refused,
    when: 'nobody is signed in to this provider',
});

export const needsTerminal = new Mode({
    code: 'accounts.needs-terminal',
    repair: 'run `spwn accounts sign-in <service> --on <machine>` in a terminal of your own',
    type: refused,
    when: 'this service asks its questions at a terminal, and no person was at one to answer',
});

export const machineOff = new Mode({
    code: 'accounts.machine-off',
    repair: 'start it with `spwn machines start <machine>`, then run it again',
    type: refused,
    when: 'the machine is stopped, so nobody can be read or signed in on it',
});

export const machineUnmade = new Mode({
    code: 'accounts.machine-unmade',
    repair: 'wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`',
    type: refused,
    when: 'the machine is not made yet, so nobody can be read or signed in on it',
});

export const machineFailed = new Mode({
    code: 'accounts.machine-failed',
    repair: 'check that the program of the service is installed there and answers, then run it again',
    type: failed,
    when: "the provider's program did not answer as its entry says it does",
});

// value: a program that ended by itself, as after a no at the page of its service: it may be there and well, so the
// person is sent to where it says why, and nothing it printed is said here.
export const signInFailed = new Mode({
    code: 'accounts.sign-in-failed',
    repair: 'sign in again; if it ends the same way, run that command yourself in a terminal of the machine, where it says why: `spwn machines ssh <machine>` opens one',
    type: failed,
    when: "the provider's program ended before anybody was signed in, as it does after a no at the page of its service",
});

// value: a new version of a provider's program that says its code or its page in words of its own.
export const wordsUnknown = new Mode({
    code: 'accounts.words-unknown',
    repair: 'run that command yourself in a terminal of the machine: `spwn machines ssh <machine>` opens one',
    type: failed,
    when: "the provider's program asked for something in words Spwn does not know, so there is nothing safe to show",
});

export const machineEnded = new Mode({
    code: 'accounts.machine-ended',
    repair: 'check with `spwn machines list` that the machine runs, start it with `spwn machines start <machine>` if it is stopped, then sign in again',
    type: failed,
    when: 'the machine was stopped or restarted, and the sign-in under way ended with it',
});

export const codeExpired = new Mode({
    code: 'accounts.code-expired',
    repair: 'ask for a new code: run `spwn accounts sign-in <service> --on <machine>` again',
    type: failed,
    when: 'nobody finished the sign-in at the page of the service while its code lasted',
});

// value: a sign-in ended here whose program is not known to have ended: a code it showed may still sign the machine in.
export const notEnded = new Mode({
    code: 'accounts.not-ended',
    repair: 'do not use its code: wait until the code is over, then read who is signed in with `spwn accounts list --on <machine>`',
    type: failed,
    when: 'the sign-in stopped here, and nothing confirmed that its program ended',
});

// value: a sign-in its person ended, here or in the window, before anybody was signed in.
export const signInCancelled = new Mode({
    code: 'accounts.cancelled',
    repair: 'run `spwn accounts sign-in <service> --on <machine>` again when you want it',
    type: refused,
    when: 'the sign-in was cancelled, its program ended on the machine and its code is of no use',
});

export const strayed = new Mode({
    code: 'accounts.page-refused',
    repair: 'check the program of the service there, and which service it is set to use',
    type: failed,
    when: "the provider's program named a page its entry does not allow, so the sign-in was stopped and the page is not shown",
});

export const list = {
    answers: signIns,
    errors: [noProvider, machineOff, machineUnmade, machineFailed],
    example: 'accounts list --on dev',
    // value: each provider asks its service over the network, so it is asked once a day, after a sign-in or a sign-out, and when
    // the check that watches the sign-ins finds another.
    fresh: {
        after: [
            'accounts.*',
            'accounts.expired',
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'plugins.*',
        ],
        most: 86_400,
    },
    inputs: listInput,
    mark: 'reads',
    name: 'accounts.list',
    scope: 'never',
    summary: 'List the sign-ins a machine is offered, and who is signed in to each.',
} as const;

export const signIn = {
    answers: started,
    errors: [
        noProvider,
        alreadySignedIn,
        needsTerminal,
        codeExpired,
        strayed,
        notEnded,
        signInCancelled,
        wordsUnknown,
        signInFailed,
        machineEnded,
        machineOff,
        machineUnmade,
        machineFailed,
    ],
    example: 'accounts sign-in gh --on dev',
    // value: the code is shown where the sign-in was asked, so it ends with the person there.
    halts: true,
    inputs: signInInput,
    lasts: 'operation',
    mark: 'acts',
    name: 'accounts.sign-in',
    scope: 'never',
    summary:
        'Sign a machine in to a service: show the page to open, and its code if it has one, then wait until it is done, or open its questions at this terminal.',
} as const;

export const signOut = {
    answers: signedOut,
    confirm: (input: { readonly service: string }) => ({
        consequence: `the sign-in to ${input.service} on the machine, until it is signed in again`,
    }),
    errors: [noProvider, notSignedIn, machineOff, machineUnmade, machineFailed, changed],
    example: 'accounts sign-out gh --on dev --yes',
    inputs: serviceInput,
    mark: 'plans',
    name: 'accounts.sign-out',
    scope: 'never',
    summary: 'Sign a machine out of a provider.',
} as const;
