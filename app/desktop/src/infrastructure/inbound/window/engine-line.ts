import type { EngineLine } from '../../../application/gateway/engine.ts';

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
        case 'incompatible': {
            return line.older === 'desktop'
                ? `The engine answers, and speaks a newer revision of its state than revision ${line.reads}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn Next.`
                : `The engine answers, and speaks an older revision of its state than revision ${line.reads}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn.`;
        }
        case 'judging': {
            return 'The engine answers. Spwn Next shows nothing until the engine says whether it can be read.';
        }
        case 'running': {
            return `Engine running · ${line.version}`;
        }
        case 'stopped': {
            return 'Engine stopped. Open Spwn to start it.';
        }
        case 'unread': {
            return `The engine answers, and its state could not be read: ${line.said}`;
        }
    }
}

/** The window, opened in the element it is given: one line, the engine's, written again at each sentence followed. */
export function open(
    root: HTMLElement,
    follow: (heard: (sentence: string) => void) => () => void,
): () => void {
    const line = root.ownerDocument.createElement('p');
    line.className = 'engine';
    root.replaceChildren(line);
    return follow((sentence) => {
        line.textContent = sentence;
    });
}
