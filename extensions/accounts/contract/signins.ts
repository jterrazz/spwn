import { changed, failed, Mode, notFound, refused, wire } from '@spwn/core/extension';

// value: one sign-in a machine is offered, who is signed in to it, when it is unread, why, and `terminal` when a
// person can sign it in now at a terminal of the machine: its entry says so, and it is signed out or expired; the field
// is absent for any other.
export const account = wire.document('', {
    provider: wire.text(),
    label: wire.text(),
    state: wire.text(),
    who: wire.text(),
    why: wire.sometimes(wire.text()),
    terminal: wire.sometimes(wire.bool()),
});

// value: every sign-in a machine is offered, and when the reading began, by the engine's clock.
export const signIns = wire.document('', {
    machine: wire.text(),
    signins: wire.list(account),
    at: wire.sometimes(wire.text()),
});

const words = wire.list(wire.text());

// value: a sign-in that has started: what the provider printed, which is the code it asks to be pasted when it asks
// for one. A sign-in held at a terminal has printed nothing yet: it answers the service's name and the words of its
// entry, which the command line opens on the machine at the terminal of the person who asked.
export const started = wire.document('', {
    machine: wire.text(),
    provider: wire.text(),
    code: wire.text(),
    label: wire.sometimes(wire.text()),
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
    when: 'the machine is signed in to this provider already',
});

export const notSignedIn = new Mode({
    code: 'accounts.not-signed-in',
    repair: 'nothing to do: `spwn accounts list --on <machine>` shows it signed out',
    type: refused,
    when: 'nobody is signed in to this provider on the machine',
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
    repair: 'check that the machine is running and holds the program, then run it again',
    type: failed,
    when: "the provider's program did not answer on the machine as its entry says it does",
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
    summary: 'List the sign-ins a machine is offered, and who is signed in to each.',
} as const;

export const signIn = {
    answers: started,
    errors: [noProvider, alreadySignedIn, needsTerminal, machineOff, machineUnmade, machineFailed],
    example: 'accounts sign-in gh --on dev',
    inputs: signInInput,
    mark: 'acts',
    name: 'accounts.sign-in',
    summary:
        'Start a sign-in on a machine: answer the code its provider asks to be pasted, or open its questions at this terminal.',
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
    summary: 'Sign a machine out of a provider.',
} as const;
