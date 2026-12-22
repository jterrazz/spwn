import { failed, Mode, notFound, refused, wire } from '@spwn/core/extension';

// value: one sign-in a machine is offered, who is signed in to it, and, when it is unread, why.
export const account = wire.document('', {
    provider: wire.text(),
    label: wire.text(),
    state: wire.text(),
    who: wire.text(),
    why: wire.sometimes(wire.text()),
});

// value: every sign-in a machine is offered, and when the reading began, by the engine's clock.
export const signIns = wire.document('', {
    machine: wire.text(),
    signins: wire.list(account),
    at: wire.sometimes(wire.text()),
});

// value: a sign-in that has started: what the provider printed, which is the code it asks to be pasted when it asks
// for one.
export const started = wire.document('', {
    machine: wire.text(),
    provider: wire.text(),
    code: wire.text(),
});

export const signedOut = wire.document('', {
    machine: wire.text(),
    provider: wire.text(),
});

const serviceInput = {
    service: { help: 'the service, as accounts list names it', how: 'argument' },
} as const;

export const noProvider = new Mode({
    code: 'accounts.no-provider',
    repair: 'run `accounts list --on <machine>` to see the available services',
    type: notFound,
    when: 'no entry of the store offers a sign-in under that name',
});

export const alreadySignedIn = new Mode({
    code: 'accounts.already-signed-in',
    repair: 'nothing to do, or sign out first with `accounts sign-out`',
    type: refused,
    when: 'the machine is signed in to this provider already',
});

export const notSignedIn = new Mode({
    code: 'accounts.not-signed-in',
    repair: 'nothing to do: `accounts list --on <machine>` shows it signed out',
    type: refused,
    when: 'nobody is signed in to this provider on the machine',
});

export const machineFailed = new Mode({
    code: 'accounts.machine-failed',
    repair: 'check that the machine is running and holds the program, then run it again',
    type: failed,
    when: "the provider's program did not answer on the machine as its entry says it does",
});

export const list = {
    answers: signIns,
    errors: [machineFailed],
    example: 'accounts list --on dev',
    inputs: {},
    mark: 'reads',
    name: 'accounts.list',
    summary: 'List the sign-ins a machine is offered, and who is signed in to each.',
} as const;

export const signIn = {
    answers: started,
    errors: [noProvider, alreadySignedIn, machineFailed],
    example: 'accounts sign-in gh --on dev',
    inputs: serviceInput,
    mark: 'acts',
    name: 'accounts.sign-in',
    summary: 'Start a sign-in on a machine, and answer the code its provider asks to be pasted.',
} as const;

export const signOut = {
    answers: signedOut,
    confirm: (input: { readonly service: string }) => ({
        consequence: `the sign-in to ${input.service} on the machine, until it is signed in again`,
    }),
    errors: [noProvider, notSignedIn, machineFailed],
    example: 'accounts sign-out gh --on dev --yes',
    inputs: serviceInput,
    mark: 'confirm',
    name: 'accounts.sign-out',
    summary: 'Sign a machine out of a provider.',
} as const;
