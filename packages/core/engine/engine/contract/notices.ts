import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: what the engine tells the owner of: an act that ran long and ended, a need that was not there before, needs
// that left, which an app draws and never posts, or a paired Mac he asked to be told of that answers again.
export type Kind = 'act-ended' | 'mac-answers' | 'need' | 'needs-left';

export const actEnded: Kind = 'act-ended';
export const newNeed: Kind = 'need';
export const needsLeft: Kind = 'needs-left';
// value: a paired Mac said something the owner is told.
export const macAnswers: Kind = 'mac-answers';

// value: how long an act runs, in milliseconds, before the engine tells its end: a shorter one ends while the owner
// still looks.
export const long = 30_000;

// value: one thing the engine tells the owner, in the words a notification of the Mac shows: its kind, a title and
// one line. The engine writes every word; the app that posts it judges none. `machine` is the machine a need is of, so
// a click on the notification opens it, none for what is of no machine.
export type Notice = {
    readonly body: string;
    readonly kind: string;
    readonly machine?: string;
    readonly title: string;
};

const notice = wire.document('Notice', {
    kind: wire.text(),
    title: wire.text(),
    body: wire.text(),
    machine: wire.sometimes(wire.text()),
});

export const noticesOf: Reads<Readonly<Record<never, never>>, Notice> = {
    answers: notice,
    errors: [],
    example: 'notices',
    inputs: {},
    mark: 'reads',
    name: 'engine.notices',
    scope: 'never',
    summary:
        'Watch what Spwn tells you: each long act as it ends, each need as it appears and when one leaves, in the words a notification shows.',
};
