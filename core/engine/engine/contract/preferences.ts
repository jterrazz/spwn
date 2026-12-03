import type { Reads } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: a line of the preferences file that the program does not read, with what to write instead.
export type Unread = { readonly instead: string; readonly key: string };

// value: the preferences file of the owner as the program reads it: where it is, said from `~/`, whether it is
// there, and each line of it the program does not read, with what to write instead.
export type Preferences = {
    readonly file: string;
    readonly found: boolean;
    readonly unread: readonly Unread[];
};

const unread = wire.document('Unread', { key: wire.text(), instead: wire.text() });

const preferences = wire.document('Preferences', {
    file: wire.text(),
    found: wire.bool(),
    unread: wire.list(unread),
});

export const badPreferences = new Mode({
    code: 'engine.bad-preferences',
    repair: 'open the file spwn preferences show names in your editor, and write one line per preference, its name then its value',
    type: refused,
    when: 'the preferences file is not one line per preference, its name then its value',
});

export const unreadablePreferences = new Mode({
    code: 'engine.unreadable-preferences',
    repair: 'check that the file and its folder are yours and readable, then run it again',
    type: failed,
    when: 'the preferences file is there but could not be read',
});

export const preferencesOf: Reads<Readonly<Record<never, never>>, Preferences> = {
    answers: preferences,
    errors: [badPreferences, unreadablePreferences],
    example: 'preferences show',
    inputs: {},
    mark: 'reads',
    name: 'preferences.show',
    summary:
        'Read the preferences file of the owner as Spwn reads it, never writing it, and each line of it Spwn does not read, with what to write instead.',
};
