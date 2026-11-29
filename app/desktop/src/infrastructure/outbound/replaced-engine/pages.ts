import type { StateMirror } from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/mirror.ts';
import type { PageRead } from '../../../application/page/document.ts';
import { overviewOf } from './overview.ts';

// value: the page that opens the Machine space, the one page this adapter gives a document for.
const OPENING = 'machine/overview';

// value: the two views that page is read from, both held by the one stream the mirror already follows: what the
// value: engine says of this Mac with the Macs elsewhere counted in its verdict, and the Macs and machines it lists.
const SUMMARY = 'overview.read+elsewhere';
const LISTING = 'machines.list';

function refused(mirror: StateMirror, view: typeof LISTING | typeof SUMMARY): string | undefined {
    const reading = mirror.reading(view);
    return reading.kind === 'failed' ? reading.error.message : mirror.refusedOf(view);
}

// invariant: a view not read yet is loading, one the engine refused is unread in the engine's words, and one read is
// invariant: its document. The list of machines is a part of that document: while it is not read, its table says so
// invariant: in the words the navigation says it with, and the rest of the page is drawn.
function opening(mirror: StateMirror, kept: boolean): PageRead {
    const summary = mirror.reading(SUMMARY);
    if (summary.kind !== 'read') {
        const why = refused(mirror, SUMMARY);
        return summary.kind === 'reading' && why === undefined
            ? { state: 'loading' }
            : { state: 'unread', why };
    }
    const listing = mirror.reading(LISTING);
    const why = refused(mirror, LISTING);
    const unlisted = why === undefined ? 'Not read from the engine yet' : `Not read: ${why}`;
    return {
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
 * document read before is said kept for as long.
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
    const say = (): void => {
        heard(opening(mirror, kept));
    };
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
