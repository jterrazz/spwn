import type { EngineLine } from '../../../application/gateway/engine.ts';

// value: a whole commit in a version, forty letters nobody reads: its first seven are said.
const SHA = /(?<short>[0-9a-f]{7})[0-9a-f]{33}/u;

// value: the way back to an engine once the process has stopped starting its own: Spwn Next starts it at its launch,
// and names no other app (plan amendment 125).
const REOPEN = 'Quit and reopen Spwn Next to start it.';

/**
 * The sentence the window says for a state of the engine: the facts are the engine's, the words are the window's,
 * but for the verdict that the engine cannot be read by this app, which is said in the engine's own sentence.
 */
export function said(line: EngineLine): string {
    switch (line.state) {
        case 'absent': {
            return line.at === undefined
                ? 'No engine is installed on this Mac. Open Spwn to install it.'
                : `No engine answers at ${line.at}. ${line.unplaced ?? REOPEN}`;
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
            return 'The engine answers. Spwn Next shows nothing until the engine says whether it can be read.';
        }
        case 'running': {
            return line.version === undefined
                ? 'Engine running'
                : `Engine running · ${line.version.replace(SHA, '$<short>')}`;
        }
        case 'stopped': {
            return `Engine stopped. ${REOPEN}`;
        }
        case 'unread': {
            return `The engine answers, and its state could not be read: ${line.said}`;
        }
    }
}
