import type { StateMirror } from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/mirror.ts';
import type { PageRead } from '../../../application/page/document.ts';
import { overviewOf, readAt } from './overview.ts';

// value: the page that opens the Machine space, the one page this adapter gives a document for.
const OPENING = 'machine/overview';

// value: the two views that page is read from, both held by the one stream the mirror already follows: what the
// value: engine says of this Mac with the Macs elsewhere counted in its verdict, and the Macs and machines it lists.
const SUMMARY = 'overview.read+elsewhere';
const LISTING = 'machines.list';

type View = typeof LISTING | typeof SUMMARY;

type Asked = 'machines.list' | 'overview.read';

const CALLS: Readonly<Record<View, Asked>> = {
    [LISTING]: 'machines.list',
    [SUMMARY]: 'overview.read',
};

const VIEWS: readonly View[] = [SUMMARY, LISTING];

type Reader = {
    readonly causes: ReadonlyMap<View, string>;
    readonly kept: boolean;
    readonly mirror: StateMirror;
};

function cause({ causes, mirror }: Reader, view: View): string | undefined {
    const reading = mirror.reading(view);
    return reading.kind === 'failed' ? reading.error.message : causes.get(view);
}

// invariant: a view not read yet is loading, one the engine refused is unread with the cause the engine gave, and
// invariant: one read is its document. The list of machines is a part of that document: while it is not read, its
// invariant: table says so, with the cause once the engine gave one, and the rest of the page is drawn.
function opening(reader: Reader): PageRead {
    const { kept, mirror } = reader;
    const summary = mirror.reading(SUMMARY);
    if (summary.kind !== 'read') {
        return summary.kind === 'reading' && mirror.refusedOf(SUMMARY) === undefined
            ? { state: 'loading' }
            : { state: 'unread', why: cause(reader, SUMMARY) };
    }
    const listing = mirror.reading(LISTING);
    const marked = mirror.refusedOf(LISTING);
    const why = cause(reader, LISTING);
    const refused =
        why === undefined
            ? `Not read. The engine marked its list of machines ${marked ?? 'unread'}, and gave no reason.`
            : `Not read. The engine said: ${why}`;
    const unlisted =
        listing.kind === 'reading' && marked === undefined
            ? 'Not read from the engine yet'
            : refused;
    return {
        at: readAt(summary.out),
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
 * document read before is said kept for as long. `asked` asks the engine for a view the stream marks refused, once
 * while the page is open, and hears what the engine said in refusing it: the stream carries the mark and never the
 * cause.
 */
export function paged(
    mirror: StateMirror,
    page: string,
    heard: (read: PageRead) => void,
    engine: {
        readonly asked: (call: Asked, said: (refusal: string) => void) => () => void;
        readonly silenced: (told: (silent: boolean) => void) => () => void;
    },
): () => void {
    if (page !== OPENING) {
        heard({ state: 'absent' });
        return () => undefined;
    }
    const causes = new Map<View, string>();
    const closers = new Map<View, () => void>();
    let kept = false;
    function say(): void {
        for (const view of VIEWS) {
            if (mirror.refusedOf(view) !== undefined && !closers.has(view)) {
                closers.set(view, () => undefined);
                closers.set(
                    view,
                    engine.asked(CALLS[view], (said) => {
                        causes.set(view, said);
                        say();
                    }),
                );
            }
        }
        heard(opening({ causes, kept, mirror }));
    }
    say();
    const unsummary = mirror.subscriberOf(SUMMARY)(say);
    const unlisting = mirror.subscriberOf(LISTING)(say);
    const unsilenced = engine.silenced((silent) => {
        if (silent !== kept) {
            kept = silent;
            say();
        }
    });
    return () => {
        unsummary();
        unlisting();
        unsilenced();
        for (const close of closers.values()) {
            close();
        }
    };
}
