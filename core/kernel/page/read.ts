import type { Button } from './button.ts';
import type { Document } from './document.ts';
import { document } from './document.ts';
import { wired } from './fields.ts';
import type { Init } from './fields.ts';

// value: what the reading of a page is, at one moment, of a closed list of five: each says its state first, with the
// facts that were given and no sentence of its own.
export type Read = Absent | Answered | Loading | Refusal | Unanswered;

// value: who was asked has not answered after that many seconds; the last document it gave is kept, when there was
// one.
export type Unanswered = {
    readonly after: number;
    readonly document?: Document | undefined;
    readonly remedy?: Button | undefined;
    readonly state: 'unanswered';
};

// value: the document, when it was read, and whether it is one kept from before that could not be read again.
export type Answered = {
    readonly at?: string | undefined;
    readonly document: Document;
    readonly kept: boolean;
    readonly state: 'read';
};

// value: the page was refused: the code of the failure when one was declared, its sentence, and the button that
// would change that when the engine knows one.
export type Refusal = {
    readonly marked?: string | undefined;
    readonly remedy?: Button | undefined;
    readonly state: 'unread';
    readonly why?: string | undefined;
};

// value: no part of this build gives a page of that name.
export type Absent = { readonly state: 'absent' };

export type Loading = { readonly state: 'loading' };

// value: what a call a button asked became, of two: done, with what it says, or refused, with why.
export type Outcome = Done | Refused;

export type Done = {
    readonly opens?: string | undefined;
    readonly says: string;
    readonly state: 'done';
};

export type Refused = { readonly state: 'refused'; readonly why: string };

export function unanswered(given: Init<Unanswered> = {}): Unanswered {
    return wired({ after: 0, state: 'unanswered', ...given });
}

export function answered(given: Init<Answered> = {}): Answered {
    return wired({ document: document(), kept: false, state: 'read', ...given }, ['at']);
}

export function refusal(given: Init<Refusal> = {}): Refusal {
    return wired({ state: 'unread', ...given }, ['marked', 'why']);
}

export function absent(): Absent {
    return { state: 'absent' };
}

export function loading(): Loading {
    return { state: 'loading' };
}

export function done(given: Init<Done> = {}): Done {
    return wired({ says: '', state: 'done', ...given }, ['opens']);
}

export function refused(given: Init<Refused> = {}): Refused {
    return wired({ state: 'refused', why: '', ...given });
}
