import { app } from '../../../../kernel/configuration/place.ts';

// value: how a permission stands, one word of four. A state is what a read returned or nothing: there is no fifth
// word, and the empty word is none of the four, so it reads as not read.
export type State = 'granted' | 'missing' | 'not-asked' | 'not-read';

// value: the system said it gives it.
export const granted: State = 'granted';
// value: the system said it does not give it, once it was asked.
export const missing: State = 'missing';
// value: the system said it was never asked for it, so asking still shows the owner its question.
export const notAsked: State = 'not-asked';
// value: nothing read it: no read of it was made, or the read could not tell.
export const notRead: State = 'not-read';

// value: who can tell the engine how a permission stands. macOS says a consent only to the process it charges, and
// for some to no process before it asks, so the engine reads none of the program's by itself. `window`: the window of
// the app, the one macOS charges with it, tells the engine; `no-one`: macOS says it to no process before the owner is
// asked, and any read of it would ask.
export type Reader = 'no-one' | 'window';

export const readByWindow: Reader = 'window';
export const readByNoOne: Reader = 'no-one';

// value: the name of the consent whose list in System Settings holds an app only once macOS asked its owner.
export const notifications = 'Notifications';

// value: one consent the program asks of the Mac it runs on: its name as the Permissions page shows it and `ask`
// takes it, why, whether a part of the work stops without it, who can read it, the pane of System Settings that holds
// it as `open` takes it, and that pane in the words the settings show.
export type Permission = {
    readonly name: string;
    readonly pane: string;
    readonly place: string;
    readonly reader: Reader;
    readonly reason: string;
    readonly required: boolean;
};

// value: what the program asks of the Mac it runs on, the rows of the Permissions page in the order it draws them.
// Each is given to the app the engine runs inside. What a plugin needs in its machine is the other list,
// the words of the plugin's manifest, and no word is in both.
export const program: readonly Permission[] = [
    {
        name: 'Local Network',
        pane: 'x-apple.systempreferences:com.apple.preference.security',
        place: 'Privacy & Security, Local Network',
        reader: readByNoOne,
        reason: 'Spwn reaches the VMs it runs on this Mac and your Macs nearby.',
        required: true,
    },
    {
        name: 'Open at login',
        pane: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
        place: 'General, Login Items',
        reader: readByWindow,
        reason: 'Spwn opens when you log in, in the menu bar.',
        required: false,
    },
    {
        name: notifications,
        pane: 'x-apple.systempreferences:com.apple.Notifications-Settings.extension',
        place: 'Notifications',
        reader: readByWindow,
        reason: 'Spwn tells you when a long act ends or needs you.',
        required: false,
    },
    {
        name: 'Touch ID',
        pane: 'x-apple.systempreferences:com.apple.Touch-ID-Settings.extension',
        place: 'Touch ID & Password',
        reader: readByWindow,
        reason: 'Touch ID confirms each password or key that leaves this Mac.',
        required: false,
    },
];

const states: ReadonlySet<string> = new Set([granted, missing, notAsked, notRead]);

function isState(word: string): word is State {
    return states.has(word);
}

// invariant: anything but the four words, the empty word included, is not read: none leads to granted.
export function said(state: string): State {
    return isState(state) ? state : notRead;
}

// invariant: why a permission reads as not read, in one sentence, so no reader takes it for given or for missing.
export function unread(permission: Permission): string {
    if (permission.reader === readByNoOne) {
        return `macOS says it to no app before it asks you, so nothing reads it: give it in ${permission.place}`;
    }
    return `the window of ${app} reads it, and has told the engine nothing yet`;
}

// invariant: the label of the button that asks for a permission, as the Permissions page draws it: none once it is
// granted, `Ask` while macOS never asked, and `Open System Settings` for every other state, since macOS asks no
// question twice and an unread one may be either.
export function asks(state: State): string {
    switch (state) {
        case granted: {
            return '';
        }
        case notAsked: {
            return 'Ask';
        }
        default: {
            return 'Open System Settings';
        }
    }
}

// value: a permission of the program by its name, or none.
export function named(name: string): Permission | undefined {
    return program.find((permission) => permission.name === name);
}
