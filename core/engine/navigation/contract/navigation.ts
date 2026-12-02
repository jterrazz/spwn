import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import type { Button } from '../../../kernel/page/button.ts';
import type { Listed } from '../../../kernel/page/navigation.ts';
import type { Document, Navigation, Read } from '../../../kernel/page/page.ts';
import { tones, units } from '../../../kernel/page/words.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import type { Wired } from '../../../kernel/schema/schema.ts';

const quantity = wire.vocabulary('Quantity', {
    note: wire.sometimes(wire.text()),
    of: wire.sometimes(wire.number()),
    things: wire.sometimes(wire.text()),
    unit: wire.words(...units),
    value: wire.number(),
});

const stamp = wire.vocabulary('Stamp', { text: wire.text(), tone: wire.words(...tones) });

const entry = wire.vocabulary('Entry', {
    label: wire.text(),
    mark: wire.text(),
    nested: wire.bool(),
    note: wire.sometimes(wire.vocabulary('Note', { amount: quantity, urgent: wire.bool() })),
    page: wire.text(),
});

const group = wire.vocabulary('Group', {
    entries: wire.list(entry),
    title: wire.sometimes(wire.text()),
    unread: wire.sometimes(wire.vocabulary('Unread', { why: wire.sometimes(wire.text()) })),
});

const place = wire.vocabulary('Place', {
    back: wire.vocabulary('Back', { label: wire.text(), page: wire.text() }),
    badge: wire.sometimes(stamp),
    entry,
    groups: wire.list(group),
});

// value: the navigation as the wire carries it: the tree of each of the three spaces, the inbox, the places, and what
// waits outside them.
const navigation = wire.vocabulary('Navigation', {
    agent: wire.list(group),
    inbox: wire.sometimes(wire.vocabulary('Inbox', { needs: wire.list(entry), waits: wire.list(entry) })),
    machine: wire.list(group),
    os: wire.list(group),
    places: wire.sometimes(wire.list(place)),
    waiting: wire.sometimes(wire.vocabulary('Waiting', { inbox: wire.integer(), settings: wire.integer() })),
});

const listed = wire.vocabulary('Listed', {
    page: wire.text(),
    reading: wire.sometimes(wire.vocabulary('Line', { says: wire.text(), state: wire.sometimes(stamp) })),
    title: wire.text(),
});

// invariant: a document of a page, and a button, are described as `any` here: the kernel's page declares no wire of
// its document yet, and the read of a page carries one. Two builds that describe the read of a page differ there
// until the kernel's page declares it.
function described<T>(): Wired<T> {
    const any = wire.any();
    return { described: any.described, holds: any.holds };
}

const reading = wire.variants('state', {
    absent: wire.vocabulary('Absent', {}),
    loading: wire.vocabulary('Loading', {}),
    read: wire.vocabulary('Answered', {
        at: wire.sometimes(wire.text()),
        document: described<Document>(),
        kept: wire.bool(),
    }),
    unanswered: wire.vocabulary('Unanswered', {
        after: wire.integer(),
        document: wire.sometimes(described<Document>()),
        remedy: wire.sometimes(described<Button>()),
    }),
    unread: wire.vocabulary('Refusal', {
        marked: wire.sometimes(wire.text()),
        why: wire.sometimes(wire.text()),
    }),
});

// value: every page this build can read, by the name an entry of the tree opens.
export type Pages = { readonly pages: readonly Listed[] };

const pages = wire.document('Pages', { pages: wire.list(listed) });

const noInput = {} as const;

// value: the page that is read, by the name its entry opens, and never by a route; the span its document offers, when
// one is picked; and, for a page read over every machine, the scope picked, `all` when none is.
const askedInput = {
    page: { help: 'the name an entry of the tree opens', how: 'argument' },
    span: { help: 'the span the page is read over, one its document offers', how: 'flag' },
    scope: { help: 'for a page of every machine: all, or the name of one machine', how: 'flag' },
} as const;

export type Asked = InputOf<typeof askedInput>;

export const unsound = new Mode({
    code: 'navigation.unsound',
    repair: 'report it: the presenter of that page owes a document its pattern holds',
    type: failed,
    when: 'a part of the program answered a page that is no sound document',
});

export const unread = new Mode({
    code: 'navigation.fleet-unread',
    repair: 'run `machines list` to read why, then list the pages again',
    type: failed,
    when: 'the machines could not be listed, so no page of a machine could be named',
});

export const unlisted = new Mode({
    code: 'navigation.unlisted',
    repair: 'report it: a page of this build has no title or no name',
    type: failed,
    when: 'the tree built from what the parts gave is not sound',
});

export const read: Reads<typeof noInput, Navigation> = {
    answers: navigation,
    errors: [unlisted],
    example: 'navigation read',
    inputs: noInput,
    mark: 'reads',
    name: 'navigation.read',
    summary: 'Read the tree of each space and of each machine, built from what every part of the program gave.',
};

export const list: Reads<typeof noInput, Pages> = {
    answers: pages,
    errors: [unread],
    example: 'pages list',
    inputs: noInput,
    mark: 'reads',
    name: 'pages.list',
    summary: 'List every page this build can read, by the name an entry of the tree opens.',
};

export const page: Reads<typeof askedInput, Read> = {
    answers: reading,
    errors: [unsound],
    example: 'pages read machine/dev/example',
    inputs: askedInput,
    mark: 'reads',
    name: 'pages.read',
    summary:
        'Read one page of blocks: the call of its part is asked, and its presenter folds the answer into a document.',
};
