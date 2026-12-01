import type { Mode } from './failure.js';

export const Needed: Mode = {
    code: 'confirmation.needed',
    repair: 'read what is lost, then run it again with --yes',
    type: 'needs-confirmation',
    when: 'the call destroys what is named above, and nothing confirmed it',
};

export const NameNeeded: Mode = {
    code: 'confirmation.name-needed',
    repair: 'read what is lost, then run it again with --confirm and that name',
    type: 'needs-confirmation',
    when: 'the call destroys what is named above, and its name was not typed again to confirm it',
};

export const WordNeeded: Mode = {
    code: 'confirmation.word-needed',
    repair: 'read what is lost, then run it again with --confirm and the word its usage writes after it',
    type: 'needs-confirmation',
    when: 'the call destroys or opens what is named above, and its word was not typed after --confirm',
};

export const Mismatch: Mode = {
    code: 'confirmation.mismatch',
    repair: 'type after --confirm the very name the command acts on',
    type: 'refused',
    when: 'the name typed after --confirm is not the one the command acts on, so nothing ran',
};

// value: what a call is asked in: whether the yes was given, the name matched by the process that holds the call,
// the name carried as typed for This Mac, whether its plan is asked, and the end of the one who asked.
// invariant: the word is given by the surface a person or an agent speaks through, never by a brick; a name matched
// gives the word too, and a yes never gives that one.
export type Asked = {
    readonly given: boolean;
    readonly gone?: AbortSignal | undefined;
    readonly named?: string;
    readonly planning: boolean;
    readonly typed?: string;
};

export const plain: Asked = { given: false, planning: false };

export function given(asked: Asked): Asked {
    return { ...asked, given: true };
}

export function named(asked: Asked, name: string): Asked {
    return { ...asked, given: true, named: name };
}

export function typed(asked: Asked, name: string): Asked {
    return { ...asked, typed: name };
}
