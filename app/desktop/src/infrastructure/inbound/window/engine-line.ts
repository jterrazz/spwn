import type { EngineLine } from '../../../application/gateway/engine.ts';

// value: a whole commit in a version, forty letters nobody reads: its first seven are said.
const SHA = /(?<short>[0-9a-f]{7})[0-9a-f]{33}/u;

/** The sentence the window says for a state of the engine: the facts are the engine's, the words are the window's. */
export function said(line: EngineLine): string {
    switch (line.state) {
        case 'absent': {
            return line.at === undefined
                ? 'No engine is installed on this Mac. Open Spwn to install it.'
                : `No engine answers at ${line.at}. Open Spwn to start it.`;
        }
        case 'connecting': {
            return 'Looking for the engine.';
        }
        case 'demo': {
            return 'This is the demo: nothing here is read from an engine, and no Mac shown is a real one.';
        }
        case 'incompatible': {
            return line.older === 'desktop'
                ? `The engine answers, and speaks a newer revision of its state than revision ${line.reads}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn Next.`
                : `The engine answers, and speaks an older revision of its state than revision ${line.reads}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn.`;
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
            return 'Engine stopped. Open Spwn to start it.';
        }
        case 'unread': {
            return `The engine answers, and its state could not be read: ${line.said}`;
        }
    }
}
