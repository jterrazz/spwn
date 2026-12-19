import { wire } from '../schema/schema.ts';
import type { Wired } from '../schema/schema.ts';
import type { Block } from './block.ts';
import type { Document } from './document.ts';
import {
    aside,
    brief,
    buttons,
    buttonWire,
    card,
    cell,
    fact,
    held,
    item,
    pick,
    said,
    setting,
    share,
    stage,
    stampWire,
    stepped,
    text,
    texts,
    tile,
    tone,
    twig,
    written,
} from './parts.ts';

const blockWire: Wired<Block> = wire.lazy(() => block);

const blocks = wire.list(blockWire);

const panel = wire.vocabulary('Panel', {
    actions: buttons,
    badge: wire.sometimes(stampWire),
    blocks,
    label: text,
    mark: text,
    says: text,
});

const briefs = wire.vocabulary('Briefs', { briefs: wire.list(brief), none: text });

const sought = wire.vocabulary('Sought', { label: text, text });

const browser = wire.vocabulary('Browser', {
    beside: panel,
    none: text,
    rows: wire.list(twig),
    sought,
});

const cards = wire.vocabulary('Cards', { aside, cards: wire.list(card), title: text });

const code = wire.vocabulary('Code', { aside, lines: wire.list(written), title: text });

const facts = wire.vocabulary('Facts', { facts: wire.list(fact), title: text });

const form = wire.vocabulary('Form', { aside, rows: wire.list(setting), title: text });

const holds = wire.vocabulary('Holds', { aside, rows: wire.list(held), title: text });

const list = wire.vocabulary('List', { aside, items: wire.list(item), title: text });

const notice = wire.vocabulary('Notice', {
    action: wire.sometimes(buttonWire),
    detail: text,
    title: text,
    tone,
});

const shares = wire.vocabulary('Shares', { parts: wire.list(share), rest: share });

const split = wire.vocabulary('Split', { main: blocks, side: blocks });

const steps = wire.vocabulary('Steps', {
    foot: text,
    on: stepped,
    steps: wire.list(stage),
    title: text,
});

const rows = wire.list(wire.list(cell));

const table = wire.vocabulary('Table', { aside, columns: texts, none: text, rows, title: text });

const tiles = wire.vocabulary('Tiles', { tiles: wire.list(tile) });

const words = wire.vocabulary('Words', { aside, text, title: text });

// value: one block of a page, of a closed list of fifteen, as the wire carries it: each by its kind.
const block = wire.variants('kind', {
    briefs,
    browser,
    cards,
    code,
    facts,
    form,
    holds,
    list,
    notice,
    shares,
    split,
    steps,
    table,
    tiles,
    words,
});

// value: the document of a page as the wire carries it, every block, button and cell by its kind: the one description
// two builds compare, and the one a read of a page is checked against.
export const documentWire: Wired<Document> = wire.vocabulary('Document', {
    actions: wire.sometimes(buttons),
    blocks,
    none: said,
    says: text,
    scope: wire.sometimes(pick),
    span: wire.sometimes(pick),
    tabs: wire.sometimes(pick),
});
