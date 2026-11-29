import type { Asked, Call, Contribution, Engine } from '../../../application/gateway/engine.ts';
import type { Outcome, PageDocument, PageRead } from '../../../application/page/document.ts';
import { READ } from './cells.ts';
import { measured, overview } from './machine.ts';
import { contributed, navigation } from './navigation.ts';
import { WORK, WORKFORCE } from './spaces.ts';

/**
 * How the demo world answers: `drawn`, every page with its document; `loading`, no page read yet; `empty`, every
 * page read and holding nothing; `failed`, no page answered in time; `refusing`, every page drawn and every call
 * refused.
 */
export type Variant = 'drawn' | 'empty' | 'failed' | 'loading' | 'refusing';

/** The variants of the demo world, by name. */
export const VARIANTS: readonly Variant[] = ['drawn', 'empty', 'failed', 'loading', 'refusing'];

type Written = (asked: Asked) => PageDocument;

// value: the page the demo world writes for an extension, by the title of its contribution. An extension it writes
// value: nothing for is answered absent, and says it is not built yet.
const EXTENDED: Readonly<Record<string, Written>> = { Activity: measured };

// invariant: the pages of the demo world are the three that open a space, declared by name, and the ones it writes
// invariant: for the extensions the program lists: the name of such a page is its contribution's, never one
// invariant: written here.
function written(contributions: readonly Contribution[]): Readonly<Record<string, Written>> {
    const needed = contributions.find((contribution) => contribution.title === 'Accounts');
    const pages: Record<string, Written> = {
        'agent/overview': () => WORKFORCE,
        'machine/overview': () => overview(needed === undefined ? undefined : contributed(needed)),
        'os/overview': () => WORK,
    };
    for (const contribution of contributions) {
        const page = EXTENDED[contribution.title];
        if (page !== undefined) {
            pages[contributed(contribution)] = page;
        }
    }
    return pages;
}

// value: how long the demo world lets a page wait before it says it did not answer, in seconds, and how long it
// value: takes to answer a call, in milliseconds: long enough for a press to be seen pending.
const WAITED = 5;
const TAKES = 400;

// invariant: a variant is answered as an engine would answer it, and the window draws it: a page not read is
// invariant: loading; one that holds nothing is its document with no block; one not answered in time is unanswered,
// invariant: with the document given last. The demo world writes no sentence and no button of those states.
function varied(document: PageDocument, variant: Variant): PageRead {
    if (variant === 'loading') {
        return { state: 'loading' };
    }
    if (variant === 'failed') {
        return { after: WAITED, document: { ...document, blocks: [] }, state: 'unanswered' };
    }
    return {
        at: READ,
        document: variant === 'empty' ? { ...document, blocks: [] } : document,
        kept: false,
        state: 'read',
    };
}

async function later(milliseconds: number): Promise<void> {
    await new Promise<void>((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

async function acknowledged(call: Call, variant: Variant): Promise<Outcome> {
    await later(TAKES);
    const made = call.target === undefined ? call.call : `${call.call} on ${call.target}`;
    return variant === 'refusing'
        ? { state: 'refused', why: `The demo world refuses every call in this variant: ${made}` }
        : { says: `Acknowledged by the demo world, and wired to nothing: ${made}`, state: 'done' };
}

/**
 * The demo world: the content of the reference, held as documents and answered at once, with no engine behind it.
 * It says it is the demo world, gives the navigation of the reference with the extensions the program contributes,
 * and answers each page it writes in the `variant` asked, under the span and the scope asked of it. A call is
 * acknowledged a moment later, or refused in the variant that refuses, and does nothing.
 */
export function demoWorld(variant: Variant, contributions: readonly Contribution[]): Engine {
    const pages = written(contributions);
    return {
        act: async (call) => await acknowledged(call, variant),
        follow: (heard) => {
            heard({ state: 'demo' });
            return () => undefined;
        },
        navigate: (heard) => {
            heard(navigation(contributions));
            return () => undefined;
        },
        read: (page, asked, heard) => {
            const document = pages[page];
            heard(document === undefined ? { state: 'absent' } : varied(document(asked), variant));
            return () => undefined;
        },
    };
}
