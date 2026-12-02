import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import type { Listed } from '../../../kernel/page/navigation.ts';
import type { Navigation, Read } from '../../../kernel/page/page.ts';
import { buttonWire, documentWire, quantityWire, stampWire } from '../../../kernel/page/page.ts';
import { wire } from '../../../kernel/schema/schema.ts';

const text = wire.text();

const said = wire.sometimes(text);

const flag = wire.bool();

const whole = wire.integer();

const note = wire.vocabulary('Note', { amount: quantityWire, urgent: flag });

const entry = wire.vocabulary('Entry', {
    label: text,
    mark: text,
    nested: flag,
    note: wire.sometimes(note),
    page: text,
});

const entries = wire.list(entry);

const unreadWhy = wire.vocabulary('Unread', { why: said });

const group = wire.vocabulary('Group', {
    entries,
    title: said,
    unread: wire.sometimes(unreadWhy),
});

const groups = wire.list(group);

const back = wire.vocabulary('Back', { label: text, page: text });

const place = wire.vocabulary('Place', {
    back,
    badge: wire.sometimes(stampWire),
    entry,
    groups,
});

const inbox = wire.vocabulary('Inbox', { needs: entries, waits: entries });

const waiting = wire.vocabulary('Waiting', { inbox: whole, settings: whole });

// value: the navigation as the wire carries it: the tree of each of the three spaces, the inbox, the places, and what
// waits outside them.
const navigation = wire.vocabulary('Navigation', {
    agent: groups,
    inbox: wire.sometimes(inbox),
    machine: groups,
    os: groups,
    places: wire.sometimes(wire.list(place)),
    waiting: wire.sometimes(waiting),
});

const line = wire.vocabulary('Line', { says: text, state: wire.sometimes(stampWire) });

const listed = wire.vocabulary('Listed', {
    page: text,
    reading: wire.sometimes(line),
    title: text,
});

const absent = wire.vocabulary('Absent', {});

const loading = wire.vocabulary('Loading', {});

const answered = wire.vocabulary('Answered', { at: said, document: documentWire, kept: flag });

const unanswered = wire.vocabulary('Unanswered', {
    after: whole,
    document: wire.sometimes(documentWire),
    remedy: wire.sometimes(buttonWire),
});

const refusal = wire.vocabulary('Refusal', { marked: said, why: said });

const reading = wire.variants('state', {
    absent,
    loading,
    read: answered,
    unanswered,
    unread: refusal,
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
    summary:
        'Read the tree of each space and of each machine, built from what every part of the program gave.',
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
