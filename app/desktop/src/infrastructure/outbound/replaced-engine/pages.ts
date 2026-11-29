import type { PageRead } from '@spwn/extension';

import type { StateMirror } from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/mirror.ts';
import { overviewOf, readAt } from './overview.ts';

// value: the page that opens the Machine space, the one page this adapter gives a document for.
const OPENING = 'machine/overview';

// value: the two views that page is read from, both held by the one stream the mirror already follows: what the
// value: engine says of this Mac with the Macs elsewhere counted in its verdict, and the Macs and machines it lists.
const SUMMARY = 'overview.read+elsewhere';
const LISTING = 'machines.list';

type View = typeof LISTING | typeof SUMMARY;

// invariant: the stream says a refused view by a mark and carries no cause, and no other frame is sent to hear one.
// invariant: So a cause is the engine's words only when the stream itself failed in them; a mark is said as a mark.
function cause(mirror: StateMirror, view: View): string | undefined {
    const reading = mirror.reading(view);
    return reading.kind === 'failed' ? reading.error.message : undefined;
}

// invariant: a view not read yet is loading, one the engine refused is unread with the mark the engine left on it,
// invariant: and one read is its document. The list of machines is a part of that document: while it is not read,
// invariant: its table says so, with that mark once the engine left one, and the rest of the page is drawn.
function unopened(mirror: StateMirror, reading: boolean): PageRead {
    const marked = mirror.refusedOf(SUMMARY);
    const said = cause(mirror, SUMMARY);
    return reading && marked === undefined
        ? { state: 'loading' }
        : {
              state: 'unread',
              ...(marked === undefined ? {} : { marked }),
              ...(said === undefined ? {} : { why: said }),
          };
}

function opening(mirror: StateMirror, kept: boolean): PageRead {
    const summary = mirror.reading(SUMMARY);
    if (summary.kind !== 'read') {
        return unopened(mirror, summary.kind === 'reading');
    }
    const at = readAt(summary.out);
    const listing = mirror.reading(LISTING);
    const marked = mirror.refusedOf(LISTING);
    const why = cause(mirror, LISTING);
    const refused =
        why === undefined
            ? `Not read. The engine marked its list of machines ${marked ?? 'unread'}, and sent no cause.`
            : `Not read. The engine said: ${why}`;
    const unlisted =
        listing.kind === 'reading' && marked === undefined
            ? 'Not read from the engine yet'
            : refused;
    return {
        ...(at === undefined ? {} : { at }),
        document: overviewOf(
            summary.out,
            listing.kind === 'read' ? listing.out : undefined,
            listing.kind === 'read' ? undefined : unlisted,
            summary.stale?.message,
        ),
        kept,
        state: 'read',
    };
}

/**
 * A page of the replaced engine, read through the mirror: answered at once, then again each time one of its views
 * moves. A page this adapter gives no document for is answered absent, once. `silenced` tells when the engine
 * stops answering, or answers and cannot be read, and when it answers again: the mirror keeps what it read, so a
 * document read before is said kept for as long. Reading a page sends the engine nothing: both views come with the
 * one stream the mirror already holds.
 */
export function paged(
    mirror: StateMirror,
    page: string,
    heard: (read: PageRead) => void,
    silenced: (told: (silent: boolean) => void) => () => void,
): () => void {
    if (page !== OPENING) {
        heard({ state: 'absent' });
        return () => undefined;
    }
    let kept = false;
    function say(): void {
        heard(opening(mirror, kept));
    }
    say();
    const unsummary = mirror.subscriberOf(SUMMARY)(say);
    const unlisting = mirror.subscriberOf(LISTING)(say);
    const unsilenced = silenced((silent) => {
        if (silent !== kept) {
            kept = silent;
            say();
        }
    });
    return () => {
        unsummary();
        unlisting();
        unsilenced();
    };
}
