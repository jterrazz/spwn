import type { Acts, Reads } from '../../../kernel/call/call.ts';
import { preferences as placed } from '../../../kernel/configuration/place.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: the preferences the program reads: the Mac this one pairs with, the editor `preferences edit` opens, and the
// program `open` starts the desktop app by. Those that name a program are read from this file alone.
export const targetKey = 'device-target';
export const editorKey = 'editor';
export const desktopKey = 'desktop';

// value: the section of a folder's configuration v0.1.0 read a program from, which is read there no more.
export const formerSection = 'cli';

// value: what a program the configuration of a folder still names is, by its key.
const former: Readonly<Record<string, string>> = {
    [desktopKey]: 'a program to open Spwn with',
    [editorKey]: 'an editor',
};

// value: what is told of a program the configuration of a folder names, by the command line and by an engine alike.
export function formerly(key: string): string {
    return `\`${formerSection}.${key}\` in the configuration.yaml of this folder names ${former[key] ?? 'a program'}: Spwn no longer reads it there; put it in ~/${placed()} as \`${key}\``;
}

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
    repair: 'edit the named file under your home as a YAML mapping with one preference per line, then run `spwn preferences show`',
    type: refused,
    when: 'the preferences file is not one line per preference, its name then its value',
});

export const unreadablePreferences = new Mode({
    code: 'engine.unreadable-preferences',
    repair: 'check that the path names a readable file you own. Back up any folder occupying that path and move it aside before retrying',
    type: failed,
    when: 'the preferences file is there but could not be read',
});

export const homeless = new Mode({
    code: 'engine.no-home',
    repair: 'run it from an account whose HOME is an absolute path',
    type: refused,
    when: 'the home of this account is not an absolute path written clean, so it holds no preferences file to open',
});

export const noEditor = new Mode({
    code: 'engine.no-editor',
    repair: "write `editor` in your preferences file as a program's name, or its whole path from the root, with plain words after it, such as `code --wait`",
    type: refused,
    when: 'the editor your preferences name cannot be run as it is written',
});

// value: the declaration of `preferences edit`, which no engine answers: the command line binds it to the owner's
// editor, run at his terminal on his preferences file, which Spwn never writes, and reads its words and its help by
// it, as it reads every command.
export const editOf: Acts<Readonly<Record<never, never>>, Readonly<Record<never, never>>> = {
    answers: wire.document('NoInput', {}),
    errors: [homeless, noEditor],
    example: 'preferences edit',
    inputs: {},
    mark: 'acts',
    name: 'preferences.edit',
    scope: 'never',
    summary:
        'Open your preferences file in your editor; Spwn never writes it for you (it only makes its folder, 0700, when it is missing, so the editor can save).',
};

export const preferencesOf: Reads<Readonly<Record<never, never>>, Preferences> = {
    answers: preferences,
    errors: [badPreferences, unreadablePreferences],
    example: 'preferences show',
    inputs: {},
    mark: 'reads',
    name: 'preferences.show',
    scope: 'never',
    summary:
        'Read the preferences file of the owner as Spwn reads it, never writing it, and each line of it Spwn does not read, with what to write instead.',
};
