import { createContext, useContext } from 'react';

import type { EngineLine } from '../../../application/gateway/engine.ts';
import { named } from '../../../application/gateway/shell.ts';

// value: a whole commit in a version, forty letters nobody reads: its first seven are said.
const SHA = /(?<short>[0-9a-f]{7})[0-9a-f]{33}/u;

// value: the name of the app the window is drawn in, as its shell holds it, which every part of the window says; none
// value: outside a window, where nothing may say a name.
export const Named = createContext<string | undefined>(undefined);

// invariant: a part of the window says the name of the app the window it is drawn in names, and no other: drawn
// invariant: outside such a window, it is refused, never said in a name of its own.
export function useApp(): string {
    const app = useContext(Named);
    if (app === undefined) {
        throw new Error('a part of the window is drawn outside a window that names its app');
    }
    return app;
}

/**
 * The sentence the window says for a state of the engine, in the window of the app named `app`: the facts are the
 * engine's, the words are the window's, but for the verdict that the engine cannot be read by this app, which is said
 * in the engine's own sentence. The way back to an engine once the process has stopped starting its own is to reopen
 * that app, which starts it at its launch, and no other (plan amendment 125).
 */
export function said(line: EngineLine, app: string): string {
    const reopen = `Quit and reopen ${app} to start it.`;
    switch (line.state) {
        case 'absent': {
            return line.at === undefined
                ? `No engine is installed on this Mac. Open ${app} to install it.`
                : `No engine answers at ${line.at}. ${line.unplaced ?? reopen}`;
        }
        case 'connecting': {
            return 'Looking for the engine.';
        }
        case 'demo': {
            return 'This is the demo: nothing here is read from an engine, and no Mac shown is a real one.';
        }
        case 'incompatible': {
            return line.said;
        }
        case 'judging': {
            return `The engine answers. ${app} shows nothing until the engine says whether it can be read.`;
        }
        case 'running': {
            return line.version === undefined
                ? 'Engine running'
                : `Engine running · ${line.version.replace(SHA, '$<short>')}`;
        }
        case 'stopped': {
            return `Engine stopped. ${reopen}`;
        }
        case 'unread': {
            return `The engine answers, and its state could not be read: ${line.said}`;
        }
    }
}

/** The sentence of a state of the engine, said in the window of the app it is drawn in. */
export function useSaid(line: EngineLine): string {
    return said(line, useApp());
}

/** A sentence of the window, said in the name of the app it is drawn in. */
export function useNamed(text: string): string {
    return named(text, useApp());
}
