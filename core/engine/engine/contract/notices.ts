import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: what the engine tells the owner of: an act that ran long and ended, a need that was not there before, or a
// paired Mac he asked to be told of that answers again.
export type Kind = 'act-ended' | 'mac-answers' | 'need';

export const actEnded: Kind = 'act-ended';
export const newNeed: Kind = 'need';
// value: a paired Mac said something the owner is told, as the oracle's `MacAnswers` (`notices.go:12`).
export const macAnswers: Kind = 'mac-answers';

// value: one thing the engine tells the owner, in the words a notification of the Mac shows: its kind, a title and
// one line. The engine writes every word; the app that posts it judges none.
export type Notice = { readonly body: string; readonly kind: string; readonly title: string };

const notice = wire.document('Notice', {
    kind: wire.text(),
    title: wire.text(),
    body: wire.text(),
});

export const noticesOf: Reads<Readonly<Record<never, never>>, Notice> = {
    answers: notice,
    errors: [],
    example: 'call engine.notices',
    inputs: {},
    mark: 'reads',
    name: 'engine.notices',
    summary:
        'Watch what Spwn tells you: each long act as it ends, and each need as it appears, in the words a notification shows.',
};
