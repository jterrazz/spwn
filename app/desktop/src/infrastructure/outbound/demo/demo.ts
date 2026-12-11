import type {
    Asked,
    ListedPage,
    Outcome,
    PageDocument,
    PageRead,
} from '@spwn/core/extension/display';

import type {
    Call,
    Contribution,
    Engine,
    Planned,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Mac, Shell } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { guided } from '../around/guide.ts';
import { settings } from '../around/settings.ts';
import { PAIRED } from './around.ts';
import { call, READ } from './cells.ts';
import { checked, contributed, declared, recorded } from './declared.ts';
import { housed, HOUSES } from './houses.ts';
import { library, twin } from './library.ts';
import { overview } from './machine.ts';
import type { Need } from './machine.ts';
import { lodge } from './machines.ts';
import { extensions, navigation, sections } from './navigation.ts';
import { libraried } from './shelves.ts';
import { SANDBOXES, WORK, WORKFORCE } from './spaces.ts';
import type { StandIns } from './stand-in.ts';
import type { Variant } from './variant.ts';

type Written = (asked: Asked) => PageDocument | undefined;

// value: what the demo remembers of the calls made on it, the pages a copy has just made, and the Mac it was handed.
type Memory = { readonly app: string; readonly fresh: Set<string>; readonly mac: Mac | undefined };

const SPACES: readonly Space[] = ['machine', 'agent', 'os'];

// value: what the demo answers a plan: no machine of it is real, so nothing is planned, and no word follows.
const UNPLANNED: Planned = {
    state: 'refused',
    why: 'a demonstration plans nothing, since none of its machines is real',
};

// invariant: a page of a Mac or a machine is its first, or one under it by the name of a page of its own; it can
// invariant: turn on or off the extensions of the program that have a page on one machine.
function lodged(
    page: string,
    contributions: readonly Contribution[],
    standIns: StandIns,
): undefined | Written {
    const kept = HOUSES.find(
        (known) => page === housed(known.name) || page.startsWith(`${housed(known.name)}/`),
    );
    if (kept === undefined) {
        return undefined;
    }
    const own = page.slice(housed(kept.name).length + 1);
    return (asked) =>
        lodge(kept, own, asked, {
            checked: (check) => checked(contributions, check)?.page,
            read: contributions
                .filter((contribution) => contribution.space === 'machine')
                .flatMap((contribution) => {
                    const line = standIns[contribution.name]?.onMac?.[kept.name];
                    return line === undefined ? [] : [{ line, page: contributed(contribution) }];
                }),
            extensions: extensions(kept, contributions, standIns),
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

// invariant: the pages of the demo are the three that open a space and the Library of each, declared by
// invariant: name; the pages of its Macs and machines; and the ones of the extensions the program lists, written
// invariant: by the demo for a history it draws or read of what stands in for the page: the name of such a page is
// invariant: its contribution's, never one written here.
function written(
    page: string,
    contributions: readonly Contribution[],
    standIns: StandIns,
    memory: Memory,
): undefined | Written {
    const opening: Readonly<Record<string, undefined | Written>> = {
        [AROUND.devices]: () => PAIRED,
        [AROUND.settings]: (asked) => settings(asked, 'reference', { app: memory.app }),
        'agent/overview': () => WORKFORCE,
        'agent/sandboxes': () => SANDBOXES,
        'machine/overview': () => overview(needed(contributions)),
        'os/overview': () => WORK,
    };
    const shelved = SPACES.find(
        (space) => page === libraried(space) || page.startsWith(`${libraried(space)}/`),
    );
    if (shelved !== undefined) {
        return (asked) => library(shelved, page, asked, memory.fresh);
    }
    const walked = guided(page, { app: memory.app, mac: memory.mac, permissions: 'reference' });
    if (walked !== undefined) {
        return () => walked;
    }
    const extension = contributions.find((contribution) => contributed(contribution) === page);
    return (
        opening[page] ??
        (extension === undefined
            ? undefined
            : (recorded(extension) ?? standIns[extension.name]?.page)) ??
        lodged(page, contributions, standIns)
    );
}

// value: how long the demo lets a page wait before it says it did not answer, in seconds, and how long it
// value: takes to answer a call, in milliseconds: long enough for a press to be seen pending.
const WAITED = 5;
const TAKES = 400;

// value: the call that would bring an answer back from an engine that did not answer: the program started again.
const REMEDY = call('Start the engine', 'engine.restart', { weight: 'primary' });

// invariant: a variant is answered as an engine would answer it, and the window draws it: a page not read is
// invariant: loading; one that holds nothing is its document with no block; one not answered in time is unanswered,
// invariant: with the document given last and the call that would bring an answer back. The demo writes no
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

// invariant: a copy to Yours is the one call the demo remembers: it answers with the page of the copy, and
// invariant: that page says it was just copied until the demo ends. Nothing is written anywhere.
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

// value: the call and the permission of the Allow the owner presses for the notifications.
const ALLOWED = { call: 'permissions.ask', target: 'Notifications' } as const;

// invariant: a name typed to confirm is held against the name of what the call is made on, as an engine would; a
// invariant: call made on nothing named carries the name typed as one of its arguments, and nothing holds it. Allow
// invariant: for the notifications is the one call the demo hands on: to the shell, which has macOS ask the owner.
async function acknowledged(
    asked: Call,
    variant: Variant,
    memory: Memory,
    allow: () => void,
): Promise<Outcome> {
    await later(TAKES);
    const said = asked.target === undefined ? asked.call : `${asked.call} on ${asked.target}`;
    if (variant === 'refusing') {
        return {
            state: 'refused',
            why: `The demo refuses every call in this variant: ${said}`,
        };
    }
    if (
        asked.confirmed.kind === 'name' &&
        asked.target !== undefined &&
        asked.confirmed.name !== asked.target
    ) {
        return {
            state: 'refused',
            why: `The name typed, ${asked.confirmed.name}, is not ${asked.target}: ${asked.call} was not made`,
        };
    }
    if (asked.call === ALLOWED.call && asked.target === ALLOWED.target) {
        allow();
        return {
            says: 'macOS asks you now whether Spwn may post notifications',
            state: 'done',
        };
    }
    const opens = made(asked, memory);
    return {
        says: `Acknowledged by the demo, and wired to nothing: ${said}`,
        state: 'done',
        ...(opens === undefined ? {} : { opens }),
    };
}

// invariant: the pages the demo lists are the sections of each Mac and machine, each by the name its card opens,
// invariant: with the line its card says, then the page of each extension a Mac reads a line of, with that line.
function listed(contributions: readonly Contribution[], standIns: StandIns): ListedPage[] {
    return HOUSES.flatMap((house) => [
        ...sections(house, contributions, standIns).flatMap((card): ListedPage[] =>
            card.opens === undefined
                ? []
                : [{ page: card.opens, reading: { says: card.line }, title: card.label }],
        ),
        ...contributions.flatMap((contribution): ListedPage[] => {
            const reading = standIns[contribution.name]?.onMac?.[house.name];
            return reading === undefined
                ? []
                : [
                      {
                          page: `${housed(house.name)}/${contribution.name}`,
                          reading,
                          title: contribution.title,
                      },
                  ];
        }),
    ]);
}

// invariant: the Guide is the program's own words, which no engine holds nothing of or fails to read: it is
// invariant: answered as drawn in every variant.
/**
 * The demo: the content of the reference, held as documents and answered at once, with no engine behind it.
 * It says it is the demo, gives the navigation of the reference with the extensions the program contributes,
 * reads of their pages what `standIns` says, by the name each is handed under, and answers each page it writes
 * in the `variant` asked, under what is asked of it. A call is acknowledged a moment later, or refused in the
 * variant that refuses, and does nothing, but Allow for the notifications, which reaches the shell's `allow`. Its
 * Guide says the `mac` the shell read, or that it was not read, and its pages name the `app` the shell names.
 */
export function demoEngine(
    variant: Variant,
    contributions: readonly Contribution[],
    standIns: StandIns,
    { allow, app, mac }: Pick<Shell, 'allow' | 'app' | 'mac'>,
): Engine {
    const memory: Memory = { app, fresh: new Set(), mac };
    return {
        act: async (asked) => await acknowledged(asked, variant, memory, allow),
        follow: (heard) => {
            heard({ state: 'demo' });
            return () => undefined;
        },
        list: (heard) => {
            heard(listed(contributions, standIns));
            return () => undefined;
        },
        navigate: (heard) => {
            heard(navigation(contributions, standIns));
            return () => undefined;
        },
        plan: async () => await Promise.resolve(UNPLANNED),
        read: (page, asked, heard) => {
            const document = written(page, contributions, standIns, memory)?.(asked);
            const how =
                guided(page, { app, mac, permissions: 'reference' }) === undefined
                    ? variant
                    : 'drawn';
            heard(document === undefined ? { state: 'absent' } : varied(document, how));
            return () => undefined;
        },
    };
}
