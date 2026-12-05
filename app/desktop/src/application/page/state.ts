import type { Action, PageDocument, PageRead } from '@spwn/core/extension/display';

import type { EngineLine } from '../gateway/engine.ts';

/**
 * The state a page is shown in, of a closed list: `unbuilt`, no document is given for it; `loading`, nothing was
 * read yet; `unread`, the engine refused it; `unanswered`, the engine said nothing for `after` seconds, the head of
 * what it gave last kept; `empty`, it was read and holds nothing, its head kept, and whether it is `kept` from a read
 * the engine is not answering since; `drawn`, its document; `kept`, the
 * document read last, with the instant it was read, shown while the engine does not answer; `lost`, the engine
 * cannot be read and nothing was read.
 */
export type Shown =
    | {
          readonly after: number;
          readonly document: PageDocument | undefined;
          readonly remedy: Action | undefined;
          readonly state: 'unanswered';
      }
    | { readonly at: string | undefined; readonly document: PageDocument; readonly state: 'drawn' }
    | { readonly at: string | undefined; readonly document: PageDocument; readonly state: 'kept' }
    | { readonly document: PageDocument; readonly kept: boolean; readonly state: 'empty' }
    | {
          readonly marked: string | undefined;
          readonly remedy: Action | undefined;
          readonly state: 'unread';
          readonly why: string | undefined;
      }
    | { readonly state: 'loading' }
    | { readonly state: 'lost' }
    | { readonly state: 'unbuilt' };

// invariant: an engine that runs, one that says it is stopped, one that says it is not installed and the demo
// invariant: all answer, the absent one being absent from nowhere. One still looked for has said nothing yet. Every
// invariant: other line is an engine the desktop reads nothing from, so a page it never read has nothing to show.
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
        case 'demo':
        case 'running':
        case 'stopped': {
            return 'yes';
        }
    }
}

/** Whether the line is of an engine the desktop reads nothing from: nobody answers, or it answers what is unread. */
export function unanswering(line: EngineLine): boolean {
    return answers(line) === 'no';
}

// invariant: a document holds nothing when no block of it has anything to draw: no block at all, or tables with no
// invariant: row, tiles with no tile and cards with no card. Any other block is always something.
function holds(document: PageDocument): boolean {
    return document.blocks.some((block) => {
        if (block.kind === 'table') {
            return block.rows.length > 0;
        }
        if (block.kind === 'cards') {
            return block.cards.length > 0;
        }
        return block.kind === 'tiles' ? block.tiles.length > 0 : true;
    });
}

/**
 * The state a page is shown in, from the line of the engine and what it answered for the page. A document is shown
 * whatever the line says: whether it is the one read last is said with it, by who read it. A document that holds
 * nothing is shown empty, read now or kept, so a kept page never draws its nothing otherwise than the live one did.
 */
export function showing(line: EngineLine, read: PageRead): Shown {
    if (read.state === 'absent') {
        return { state: 'unbuilt' };
    }
    if (read.state === 'unanswered') {
        return {
            after: read.after,
            document: read.document,
            remedy: read.remedy,
            state: 'unanswered',
        };
    }
    if (read.state === 'read') {
        if (!holds(read.document)) {
            return { document: read.document, kept: read.kept, state: 'empty' };
        }
        return read.kept
            ? { at: read.at, document: read.document, state: 'kept' }
            : { at: read.at, document: read.document, state: 'drawn' };
    }
    const answering = answers(line);
    if (answering === 'no') {
        return { state: 'lost' };
    }
    return read.state === 'unread' && answering === 'yes'
        ? { marked: read.marked, remedy: read.remedy, state: 'unread', why: read.why }
        : { state: 'loading' };
}
