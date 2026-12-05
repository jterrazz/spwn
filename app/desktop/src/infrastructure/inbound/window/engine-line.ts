import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';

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
                ? 'The engine is newer than Spwn Next can read. Update Spwn Next.'
                : 'The engine is older than Spwn Next can read. Update Spwn.';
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

/**
 * The window, opened in the element it is given: one line, the engine's, said again each time it changes. `drawn`
 * is told at each line, so the shell shows the window once there is something to read.
 */
export function open(root: HTMLElement, engine: Engine, drawn: () => void): () => void {
    const line = root.ownerDocument.createElement('p');
    line.className = 'engine';
    root.replaceChildren(line);
    return engine.follow((heard) => {
        line.dataset.state = heard.state;
        line.textContent = said(heard);
        drawn();
    });
}
