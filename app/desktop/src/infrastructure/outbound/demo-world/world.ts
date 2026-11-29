import type {
    Asked,
    Call,
    Contribution,
    Engine,
    Space,
} from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import type { Outcome, PageDocument, PageRead } from '../../../application/page/document.ts';
import { guided, PAIRED, PERMITTED } from './around.ts';
import { call, READ } from './cells.ts';
import { checked, contributed, declared, recorded } from './declared.ts';
import { housed, HOUSES } from './houses.ts';
import { library, twin } from './library.ts';
import { overview } from './machine.ts';
import type { Need } from './machine.ts';
import { lodge } from './machines.ts';
import { navigation, sections } from './navigation.ts';
import { libraried } from './shelves.ts';
import { WORK, WORKFORCE } from './spaces.ts';

/**
 * How the demo world answers: `drawn`, every page with its document; `loading`, no page read yet; `empty`, every
 * page read and holding nothing; `failed`, no page answered in time; `refusing`, every page drawn and every call
 * refused.
 */
export type Variant = 'drawn' | 'empty' | 'failed' | 'loading' | 'refusing';

/** The variants of the demo world, by name. */
export const VARIANTS: readonly Variant[] = ['drawn', 'empty', 'failed', 'loading', 'refusing'];

type Written = (asked: Asked) => PageDocument | undefined;

// value: what the demo world remembers of the calls made on it: the pages a copy has just made.
type Memory = { readonly fresh: Set<string> };

const SPACES: readonly Space[] = ['machine', 'agent', 'os'];

// invariant: a page of a Mac or a machine is its first, or one under it by the name of a room of its own; its
// invariant: sections are its rooms and the extensions of the program that have a page on one machine.
function lodged(page: string, contributions: readonly Contribution[]): undefined | Written {
    const kept = HOUSES.find(
        (known) => page === housed(known.name) || page.startsWith(`${housed(known.name)}/`),
    );
    if (kept === undefined) {
        return undefined;
    }
    const room = page.slice(housed(kept.name).length + 1);
    return (asked) =>
        lodge(kept, room, asked, {
            checked: (check) => checked(contributions, check)?.page,
            glanced: contributions
                .filter((contribution) => contribution.space === 'machine')
                .flatMap((contribution) =>
                    contribution.glances.map((glance) => ({
                        glance,
                        page: contributed(contribution),
                    })),
                ),
            sections: sections(kept, contributions),
        });
}

// invariant: the need the page that opens Machine says is the first finding of the extensions that waits for the
// invariant: owner, answered on the page of the extension whose check found it.
function needed(contributions: readonly Contribution[]): Need | undefined {
    return declared(contributions)
        .flatMap(({ contribution, findings, page }) =>
            findings
                .filter((finding) => finding.needs)
                .map((finding): Need => ({
                    detail: finding.detail,
                    opens: { page, title: contribution.title },
                    says: finding.says,
                })),
        )
        .at(0);
}

// invariant: the pages of the demo world are the three that open a space and the Library of each, declared by
// invariant: name; the pages of its Macs and machines; and the ones it writes for the extensions the program lists:
// invariant: the name of such a page is its contribution's, never one written here.
function written(
    page: string,
    contributions: readonly Contribution[],
    memory: Memory,
): undefined | Written {
    const opening: Readonly<Record<string, Written>> = {
        [AROUND.devices]: () => PAIRED,
        [AROUND.settings]: () => PERMITTED,
        'agent/overview': () => WORKFORCE,
        'machine/overview': () => overview(needed(contributions)),
        'os/overview': () => WORK,
    };
    const shelved = SPACES.find(
        (space) => page === libraried(space) || page.startsWith(`${libraried(space)}/`),
    );
    if (shelved !== undefined) {
        return (asked) => library(shelved, page, asked, memory.fresh);
    }
    const walked = guided(page);
    if (walked !== undefined) {
        return () => walked;
    }
    const extension = contributions.find((contribution) => contributed(contribution) === page);
    return (
        opening[page] ??
        (extension === undefined ? undefined : recorded(extension)) ??
        lodged(page, contributions)
    );
}

// value: how long the demo world lets a page wait before it says it did not answer, in seconds, and how long it
// value: takes to answer a call, in milliseconds: long enough for a press to be seen pending.
const WAITED = 5;
const TAKES = 400;

// value: the call that would bring an answer back from a world that did not answer: the program started again.
const REMEDY = call('Start the engine', 'restart', { weight: 'primary' });

// invariant: a variant is answered as an engine would answer it, and the window draws it: a page not read is
// invariant: loading; one that holds nothing is its document with no block; one not answered in time is unanswered,
// invariant: with the document given last and the call that would bring an answer back. The demo world writes no
// invariant: sentence of those states.
function varied(document: PageDocument, variant: Variant): PageRead {
    if (variant === 'loading') {
        return { state: 'loading' };
    }
    if (variant === 'failed') {
        return {
            after: WAITED,
            document: { ...document, blocks: [] },
            remedy: REMEDY,
            state: 'unanswered',
        };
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

// invariant: a copy to Yours is the one call the demo world remembers: it answers with the page of the copy, and
// invariant: that page says it was just copied until the world ends. Nothing is written anywhere.
function made(asked: Call, memory: Memory): string | undefined {
    if (asked.call !== 'library.copy' || asked.target === undefined) {
        return undefined;
    }
    const { target } = asked;
    const copy = SPACES.map((space) => twin(space, target)).find((page) => page !== undefined);
    if (copy !== undefined) {
        memory.fresh.add(copy);
    }
    return copy;
}

// invariant: a name typed to confirm is held against the name of what the call is made on, as an engine would.
async function acknowledged(asked: Call, variant: Variant, memory: Memory): Promise<Outcome> {
    await later(TAKES);
    const said = asked.target === undefined ? asked.call : `${asked.call} on ${asked.target}`;
    if (variant === 'refusing') {
        return {
            state: 'refused',
            why: `The demo world refuses every call in this variant: ${said}`,
        };
    }
    if (asked.confirmed.kind === 'name' && asked.confirmed.name !== asked.target) {
        return {
            state: 'refused',
            why: `The name typed, ${asked.confirmed.name}, is not ${asked.target ?? 'its name'}: ${asked.call} was not made`,
        };
    }
    const opens = made(asked, memory);
    return {
        says: `Acknowledged by the demo world, and wired to nothing: ${said}`,
        state: 'done',
        ...(opens === undefined ? {} : { opens }),
    };
}

// invariant: the Guide is the program's own words, which no engine holds nothing of or fails to read: it is
// invariant: answered as drawn in every variant.
/**
 * The demo world: the content of the reference, held as documents and answered at once, with no engine behind it.
 * It says it is the demo world, gives the navigation of the reference with the extensions the program contributes,
 * and answers each page it writes in the `variant` asked, under what is asked of it. A call is acknowledged a
 * moment later, or refused in the variant that refuses, and does nothing.
 */
export function demoWorld(variant: Variant, contributions: readonly Contribution[]): Engine {
    const memory: Memory = { fresh: new Set() };
    return {
        act: async (asked) => await acknowledged(asked, variant, memory),
        follow: (heard) => {
            heard({ state: 'demo' });
            return () => undefined;
        },
        navigate: (heard) => {
            heard(navigation(contributions));
            return () => undefined;
        },
        read: (page, asked, heard) => {
            const document = written(page, contributions, memory)?.(asked);
            const how = guided(page) === undefined ? variant : 'drawn';
            heard(document === undefined ? { state: 'absent' } : varied(document, how));
            return () => undefined;
        },
    };
}
