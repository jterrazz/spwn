import type { Context } from '../kernel/confirmation/context.ts';
import type { Mode } from '../kernel/failure/mode.ts';
import type { Document } from '../kernel/page/document.ts';
import type { Icon } from '../kernel/page/icon.ts';
import type { Pattern } from '../kernel/page/pattern.ts';
import type { Tone, Unit } from '../kernel/page/words.ts';
import type { Machine } from './machine.ts';

// value: the vocabulary of a page, under the one import an extension has: what a presenter answers, block by block.
// A document holds no route, no markup and no colour.
export type { Block, Split } from '../kernel/page/block.ts';
export type { Briefs, Notice, Table, Tiles } from '../kernel/page/blocks.ts';
export type { Ask, Asks, Button, Open } from '../kernel/page/button.ts';
export type {
    Card,
    Cards,
    Figure,
    Glyphs,
    Preview,
    Rest,
    Screen,
    Sketch,
    Stamp,
    Swatches,
    Trend,
} from '../kernel/page/cards.ts';
export type {
    Amount,
    Badge,
    Cell,
    Duration,
    Instant,
    Meter,
    Named,
    Pressed,
    Spark,
    Text,
} from '../kernel/page/cells.ts';
export type { Document, Option, Pick } from '../kernel/page/document.ts';
export type { Fact, Facts, Item, List, Share, Shares } from '../kernel/page/facts.ts';
export type { Chip, Code, Held, Holds, Part, Word, Words, Written } from '../kernel/page/files.ts';
export type { Choice, Choosing, Control, Form, Setting, Switch } from '../kernel/page/form.ts';
export type { Icon } from '../kernel/page/icon.ts';
export type { Pattern } from '../kernel/page/pattern.ts';
export type { Quantity, Series } from '../kernel/page/quantity.ts';
export type { Brief, Measured, Reading, Said, Tile } from '../kernel/page/tile.ts';
export type { Browser, Panel, Sought, Twig, Waits } from '../kernel/page/tree.ts';
export type { Field, Stage, Stepped, Steps } from '../kernel/page/walk.ts';
export type { Tone, Unit } from '../kernel/page/words.ts';

// value: the makers of the vocabulary, one for each kind of a block, a cell or a part of a document, so that an
// extension builds every value the API names under its one import. Go wrote each as a struct literal.
export { split } from '../kernel/page/block.ts';
export { briefs, notice, table, tiles } from '../kernel/page/blocks.ts';
export { ask, asks, open } from '../kernel/page/button.ts';
export {
    card,
    cards,
    figure,
    glyphs,
    rest,
    screen,
    sketch,
    stamp,
    swatches,
    trend,
} from '../kernel/page/cards.ts';
export {
    amount,
    badge,
    duration,
    instant,
    meter,
    named,
    pressed,
    spark,
    text,
} from '../kernel/page/cells.ts';
export { document, option, pick } from '../kernel/page/document.ts';
export { fact, facts, item, list, share, shares } from '../kernel/page/facts.ts';
export { chip, code, held, word, words, written } from '../kernel/page/files.ts';
export { choice, choosing, form, setting, switcher } from '../kernel/page/form.ts';
export { quantity, series } from '../kernel/page/quantity.ts';
export { brief, measured, said, tile } from '../kernel/page/tile.ts';
export { browser, panel, sought, twig, waits } from '../kernel/page/tree.ts';
export { field, stage, stepped, steps } from '../kernel/page/walk.ts';

// value: every icon a page may say, sorted.
export { icons } from '../kernel/page/icon.ts';

// value: the page a row opens for a machine it names: the machine's place in the tree, as the tree names it.
export { machinePlace } from '../kernel/page/navigation.ts';

export const dashboard: Pattern = 'dashboard';
export const listing: Pattern = 'table';
export const object: Pattern = 'object';
export const gallery: Pattern = 'gallery';
export const prose: Pattern = 'document';
export const settings: Pattern = 'settings';

export const arrowsIcon: Icon = 'arrows';
export const checklistIcon: Icon = 'checklist';
export const databaseIcon: Icon = 'database';
export const gridIcon: Icon = 'grid';
export const keyIcon: Icon = 'key';
export const layersIcon: Icon = 'layers';
export const linkIcon: Icon = 'link';
export const plugIcon: Icon = 'plug';
export const pulseIcon: Icon = 'pulse';
export const serverIcon: Icon = 'server';
export const shapesIcon: Icon = 'shapes';
export const sunIcon: Icon = 'sun';

export const bad: Tone = 'bad';
export const busy: Tone = 'busy';
const fresh: Tone = 'new';
export { fresh as new };
export const ok: Tone = 'ok';
export const plain: Tone = 'plain';
export const warn: Tone = 'warn';

export const asksNothing = 'none';
export const asksYes = 'yes';
export const asksName = 'name';

export const lineAdded = 'added';
export const lineChanged = 'changed';
export const linePlain = 'plain';

export const count: Unit = 'count';
export const gigabytes: Unit = 'GB';
export const megabytes: Unit = 'MB';
export const megabytesASec: Unit = 'MB/s';
export const minutes: Unit = 'min';
export const percent: Unit = 'percent';

// value: a page of the program, for one machine: the call that answers what it shows, the pattern it is laid out
// in, and who draws its body, one of two. By default it is blocks: a presenter folds the answer into a document, and
// the program draws it. The escape is code: the body is the file `display/<code>.ts` of the extension, written
// against `@spwn/extension`. The frame around a body, its head, its commands and its sheets are the program's either
// way.
export type Page = {
    // invariant: lowercase, and unique in the program.
    readonly id: string;
    readonly title: string;
    // value: what a face draws beside the page in its tree, one of the icons of the closed list the program draws: the
    // program names no extension, so it draws the icon it is given.
    readonly icon: Icon;
    // value: the place of the page in the tree of its space, from 1.
    // invariant: no other page of that space says it.
    readonly order: number;
    // value: the layout of the page, one of the six the program draws.
    readonly pattern: Pattern;
    // invariant: the name of a call of this extension that changes nothing.
    readonly answers: string;
    // value: the calls the buttons of the page make, by name: the acts a face lets through for the program.
    // invariant: an extension's page declares calls of this extension alone; a part of the core's may declare a call
    // the program answers of another brick of the core, never an extension's. A document of the page whose button
    // makes a call it did not declare is refused before it reaches a face.
    readonly acts?: readonly string[];
    // value: the presenter: what the call answered, in; the document of the page, out. It is pure: it asks nothing,
    // reads no clock, and says nothing the answer did not give.
    // invariant: absent exactly when `code` is said.
    readonly blocks?: (answer: string) => Document;
    // value: the presenter of the page read over every machine at once: the `Scoped` of what the call answered on each
    // machine of the scope, in; the document of the page, out, pure as `blocks` is. The program fans the read out, and
    // the page is listed in its space once, beside the machines. Absent for a page read one machine at a time.
    // invariant: said only beside `blocks`.
    readonly every?: (scoped: string) => Document;
    // value: the name of the file of `display/` that draws the body.
    readonly code?: string;
    // value: the one line the page says of a machine where it is not open: in the overview and in the menu bar,
    // under its title. A page that says none has no line there.
    readonly brief?: (context: Context, machine: Machine) => Promise<string>;
    // value: the refusals of its call that say a state of the machine, no fault: a fresh machine that follows no file, a
    // machine a Mac keeps awake. The page is read empty there, saying the refusal's sentence, never that it could not
    // be read (QA-REAL part 3, R15). None: every refusal is one.
    readonly emptyWhen?: readonly Mode[];
};
