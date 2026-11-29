import type { EngineLine } from '../gateway/engine.ts';
import type { PageDocument, PageRead } from './document.ts';

/**
 * The state a page is shown in, of a closed list: `unbuilt`, no document is given for it; `loading`, nothing was
 * read yet; `unread`, the engine refused it; `empty`, it was read and holds nothing; `drawn`, its document; `kept`,
 * the document read last, with the instant it was read, shown while the engine does not answer; `lost`, the engine cannot be read and nothing
 * was read.
 */
export type Shown =
    | { readonly at: string | undefined; readonly document: PageDocument; readonly state: 'kept' }
    | { readonly document: PageDocument; readonly state: 'drawn' }
    | {
          readonly marked: string | undefined;
          readonly state: 'unread';
          readonly why: string | undefined;
      }
    | { readonly state: 'empty' }
    | { readonly state: 'loading' }
    | { readonly state: 'lost' }
    | { readonly state: 'unbuilt' };

// invariant: an engine that runs, one that says it is stopped and one that says it is not installed all answer, the
// invariant: last being absent from nowhere. One still looked for has said nothing yet. Every other line is an
// invariant: engine the desktop reads nothing from, so a page it never read has nothing to show.
function answers(line: EngineLine): 'no' | 'not yet' | 'yes' {
    switch (line.state) {
        case 'absent': {
            return line.at === undefined ? 'yes' : 'no';
        }
        case 'connecting': {
            return 'not yet';
        }
        case 'incompatible':
        case 'judging':
        case 'unread': {
            return 'no';
        }
        case 'running':
        case 'stopped': {
            return 'yes';
        }
    }
}

/**
 * The state a page is shown in, from the line of the engine and what it answered for the page. A document is shown
 * whatever the line says: whether it is the one read last is said with it, by who read it.
 */
export function showing(line: EngineLine, read: PageRead): Shown {
    if (read.state === 'absent') {
        return { state: 'unbuilt' };
    }
    if (read.state === 'read') {
        if (read.kept) {
            return { at: read.at, document: read.document, state: 'kept' };
        }
        return read.document.blocks.length === 0
            ? { state: 'empty' }
            : { document: read.document, state: 'drawn' };
    }
    const answering = answers(line);
    if (answering === 'no') {
        return { state: 'lost' };
    }
    return read.state === 'unread' && answering === 'yes'
        ? { marked: read.marked, state: 'unread', why: read.why }
        : { state: 'loading' };
}
