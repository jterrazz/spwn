import { createContext, useContext } from 'react';

import type { EngineLine } from '../../../application/gateway/engine.ts';
import { named, product } from '../../../application/gateway/shell.ts';

// value: a whole commit in a version, forty letters nobody reads: its first seven are said.
const SHA = /(?<short>[0-9a-f]{7})[0-9a-f]{33}/u;

// value: the name of the app the window is drawn in, as its shell holds it, which every part of the window says; the
// value: product's word where no shell names it.
export const Named = createContext<string>(product);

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
    return said(line, useContext(Named));
}

/** A sentence of the window, said in the name of the app it is drawn in. */
export function useNamed(text: string): string {
    return named(text, useContext(Named));
}
