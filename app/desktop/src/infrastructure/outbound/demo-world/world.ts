import type { Engine, NavigationEntry } from '../../../application/gateway/engine.ts';
import type { PageDocument, PageRead } from '../../../application/page/document.ts';
import { act, paged } from './cells.ts';
import { MEASURED, OVERVIEW } from './machine.ts';
import { NAVIGATION } from './navigation.ts';
import { WORK, WORKFORCE } from './spaces.ts';

/**
 * How the demo world answers a page it holds: `drawn`, its document; `loading`, not read yet; `empty`, read and
 * holding nothing; `failed`, the engine did not answer.
 */
export type Variant = 'drawn' | 'empty' | 'failed' | 'loading';

/** The variants of the demo world, by name. */
export const VARIANTS: readonly Variant[] = ['drawn', 'empty', 'failed', 'loading'];

// value: the pages the demo world holds a document for, each by the name its entry opens. Every other page is
// value: answered absent, and says it is not built yet.
const PAGES: Readonly<Record<string, PageDocument>> = {
    [paged('agent', 'Overview')]: WORKFORCE,
    [paged('machine', 'Activity')]: MEASURED,
    [paged('machine', 'Overview')]: OVERVIEW,
    [paged('os', 'Overview')]: WORK,
};

function entered(page: string): NavigationEntry | undefined {
    return Object.values(NAVIGATION)
        .flat()
        .flatMap((group) => group.entries)
        .find((entry) => entry.page === page);
}

// invariant: a page with nothing yet keeps its head and says so in the place of its body; a page the engine did not
// invariant: answer says that above, then that there is nothing to show. Both are the reference's own sentences.
function varied(page: string, document: PageDocument, variant: Variant): PageRead {
    if (variant === 'loading') {
        return { state: 'loading' };
    }
    const entry = entered(page);
    const blocks: PageDocument['blocks'] =
        variant === 'empty'
            ? [
                  {
                      action: act('Read how it fills', 'guide.read'),
                      detail: 'What a machine reports appears here as soon as it does.',
                      kind: 'blank',
                      mark: entry?.mark ?? 'grid',
                      title: `Nothing in ${entry?.label ?? 'this page'} yet`,
                  },
              ]
            : [
                  {
                      action: act('Try again', 'page.retry'),
                      detail: 'This page could not be read: no answer in 5 s. What you saw last is kept.',
                      kind: 'notice',
                      title: 'The engine did not answer',
                      tone: 'bad',
                  },
                  {
                      action: act('Start the engine', 'engine.start', 'primary'),
                      detail: 'The engine runs on this Mac. Start it, then try again.',
                      kind: 'blank',
                      mark: 'bad',
                      title: 'Nothing to show',
                  },
              ];
    return {
        at: undefined,
        document: variant === 'drawn' ? document : { ...document, blocks },
        kept: false,
        state: 'read',
    };
}

/**
 * The demo world: the content of the reference, held as documents and answered at once, with no engine behind it.
 * It says its engine runs, gives the navigation of the reference, and answers each page it holds in the `variant`
 * asked. A declared button is acknowledged in one sentence and does nothing: no intent is wired to an engine.
 */
export function demoWorld(variant: Variant = 'drawn'): Engine {
    return {
        follow: (heard) => {
            heard({ state: 'running', version: 'demo' });
            return () => undefined;
        },
        intend: (intent) => `Acknowledged by the demo world, and wired to nothing yet: ${intent}`,
        navigate: (heard) => {
            heard(NAVIGATION);
            return () => undefined;
        },
        read: (page, heard) => {
            const document = PAGES[page];
            heard(document === undefined ? { state: 'absent' } : varied(page, document, variant));
            return () => undefined;
        },
    };
}
