import { createContext, useContext } from 'react';

// value: what a setting's origin glyph asks the Why popover to say: the machine, the setting, and the extension that
// value: sets it when one does (the Machinefile declares it otherwise).
export type Why = {
    readonly extension?: string;
    readonly machine: string;
    readonly setting: string;
};

// value: what the sheet that edits an extension's value is opened on: the extension and the level it writes.
export type Edit = { readonly extension: string; readonly level: string };

// value: the overlays this tab opens and does not own: the Why popover and the edit-an-extension sheet (lot UI-9), and
// value: the Machinefile change sheet (lot UI-11), which lists the Machinefiles and asks machinefile.follow only once
// value: one is picked; each is handed the element that opened it, to return the focus there.
export type Openers = {
    readonly change: (machine: string, opener: HTMLElement) => void;
    readonly edit: (edit: Edit, opener: HTMLElement) => void;
    readonly why: (why: Why, opener: HTMLElement) => void;
};

// value: until the overlays land, an opener says in the live region that it is not built yet.
export function saying(say: (said: string) => void): Openers {
    return {
        change: () => {
            say('Changing the Machinefile is not built yet.');
        },
        edit: () => {
            say('Editing an extension is not built yet.');
        },
        why: () => {
            say('The Why popover is not built yet.');
        },
    };
}

export const Opened = createContext<null | Openers>(null);

export function useOpeners(fallback: Openers): Openers {
    return useContext(Opened) ?? fallback;
}
