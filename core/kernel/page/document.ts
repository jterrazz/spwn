import { soundBlock } from './block.ts';
import type { Block } from './block.ts';
import type { Briefs, Table } from './blocks.ts';
import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import { firstOf, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { fitting } from './pattern.ts';
import type { Browser } from './tree.ts';
import { mostSteps } from './words.ts';

// value: one choice among a few: its options, each by the id a pick sends and the label it is read by, and the id
// picked.
export type Pick = { readonly options: readonly Option[]; readonly picked: string };

export type Option = { readonly id: string; readonly label: string };

// value: the document of a page: the sentence under its name, the actions of its head, what is picked beside and
// under them, its body as blocks in the order they are drawn, and what it says of itself while it holds none.
export type Document = {
    readonly actions?: readonly Button[] | undefined;
    readonly blocks: readonly Block[];
    readonly none?: string | undefined;
    readonly says: string;
    readonly scope?: Pick | undefined;
    readonly span?: Pick | undefined;
    readonly tabs?: Pick | undefined;
};

export function option(given: Init<Option> = {}): Option {
    return wired({ id: '', label: '', ...given });
}

export function pick(given: Init<Pick> = {}): Pick {
    return wired({ options: [], picked: '', ...given });
}

export function document(given: Init<Document> = {}): Document {
    return wired({ blocks: [], says: '', ...given }, ['actions', 'none']);
}

// value: whether a page, or a block that lists, holds nothing, so that its words for none are said: the page says it,
// and a face asks it rather than count.
export function empty(held: Briefs | Browser | Document | Table): boolean {
    if ('blocks' in held) {
        return held.blocks.length === 0;
    }
    return 'briefs' in held ? held.briefs.length === 0 : held.rows.length === 0;
}

export function fits(held: Document, pattern: string): string {
    return fitting(pattern, held.blocks);
}

// invariant: a document is sound before it is sent: it says its sentence, it offers two next steps at most, every
// tone, unit and weight is one of its closed list, every row of a table holds one cell per column, a table may go
// untitled, an empty table or line of briefs says what it says when it holds nothing, and an action names a call or a
// page. A document holds no route, no markup and no colour: its types have no place for one.
export function sound(held: Document): string {
    const actions = held.actions ?? [];
    if (held.says === '') {
        return 'the page does not say its sentence';
    }
    if (actions.length > mostSteps) {
        return `the page offers ${actions.length} next steps: a page ends with two at most`;
    }
    const said = firstOf(actions.map((one) => soundButton(one)));
    if (said !== '') {
        return said;
    }
    const at = held.blocks.findIndex((one) => soundBlock(one) !== '');
    const block = held.blocks[at];
    return block === undefined ? '' : `block ${at + 1}: ${soundBlock(block)}`;
}
