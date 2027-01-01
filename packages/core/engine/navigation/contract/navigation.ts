import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import type { Listed } from '../../../kernel/page/navigation.ts';
import { listedWire, navigationWire, readWire } from '../../../kernel/page/page.ts';
import type { Navigation, Read } from '../../../kernel/page/page.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: every page this build can read, by the name an entry of the tree opens.
export type Pages = { readonly pages: readonly Listed[] };

const pages = wire.document('Pages', { pages: wire.list(listedWire) });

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
    repair: 'run `spwn machines list` to read why, then list the pages again',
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
    answers: navigationWire,
    errors: [unlisted],
    example: 'navigation read',
    inputs: noInput,
    mark: 'reads',
    name: 'navigation.read',
    scope: 'never',
    summary:
        'Read the tree of the machines and of each machine, built from what every part of the program gave.',
};

export const list: Reads<typeof noInput, Pages> = {
    answers: pages,
    errors: [unread],
    example: 'pages list',
    inputs: noInput,
    mark: 'reads',
    name: 'pages.list',
    scope: 'never',
    summary: 'List every page this build can read, by the name an entry of the tree opens.',
};

export const page: Reads<typeof askedInput, Read> = {
    answers: readWire,
    errors: [unsound],
    example: 'pages read machine/dev/example',
    inputs: askedInput,
    mark: 'reads',
    name: 'pages.read',
    scope: 'never',
    summary:
        'Read one page of blocks: the call of its part is asked, and its presenter folds the answer into a document.',
};
