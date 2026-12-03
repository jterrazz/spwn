import type { Block as PageBlock } from '@spwn/core/kernel/page/block';
import type { Table as PageTable } from '@spwn/core/kernel/page/blocks';
import type { Ask, Open } from '@spwn/core/kernel/page/button';
import type { Cell as PageCell } from '@spwn/core/kernel/page/cells';
import type { Document } from '@spwn/core/kernel/page/document';
import type { Part } from '@spwn/core/kernel/page/files';
import type { Quantity } from '@spwn/core/kernel/page/quantity';
import type { Reading } from '@spwn/core/kernel/page/tile';
import type { Tone as PageTone } from '@spwn/core/kernel/page/words';

import { cell, plain } from '../ui/view.ts';
import type { Block, Cell, Fields, Tone } from '../ui/view.ts';
import { held, isDocument } from './read.ts';

// value: the tone of the command line each tone of a page is drawn in.
const tones: Readonly<Record<PageTone, Tone>> = {
    bad: 'error',
    busy: 'strong',
    new: 'strong',
    ok: 'ok',
    plain: '',
    warn: 'warn',
};

// value: the tone a line of code is drawn in by its change.
const changed: Readonly<Record<string, Tone>> = { added: 'ok', changed: 'warn' };

// value: whether a document is a page of blocks: the sentence it says, and its blocks.
export function isPage(document: unknown): document is Document {
    return (
        isDocument(document) &&
        typeof held(document, 'says') === 'string' &&
        Array.isArray(held(document, 'blocks'))
    );
}

function quiet(said: string): Block {
    return { kind: 'lines', lines: [cell(said, 'muted')] };
}

function titled(title: string, block: Block): readonly Block[] {
    return title === '' ? [block] : [{ kind: 'heading', text: plain(title) }, block];
}

function quantity(amount: Quantity): string {
    let said = String(amount.value);
    if (amount.of !== undefined) {
        said += ` / ${String(amount.of)}`;
    }
    return `${said} ${amount.unit} ${amount.things ?? ''}`.trim();
}

function reading(reads: null | Reading): string {
    if (reads === null) {
        return '';
    }
    return reads.kind === 'amount'
        ? quantity(reads.amount)
        : `${reads.figure ?? ''} ${reads.words}`.trim();
}

function label(action: Ask | null | Open): string {
    return action === null ? '' : action.label;
}

// value: one cell of a page as the command line draws it.
function drawnCell(of: null | PageCell): Cell {
    switch (of?.kind) {
        case 'text': {
            return cell(of.text, of.quiet ? 'muted' : '');
        }
        case 'named': {
            return cell(of.label, 'strong');
        }
        case 'badge': {
            return cell(of.text, tones[of.tone]);
        }
        case 'amount':
        case 'meter':
        case 'spark': {
            return plain(quantity(of.amount));
        }
        case 'instant': {
            return plain(of.at);
        }
        case 'duration': {
            return plain(`${String(of.seconds)} s`);
        }
        case 'action': {
            return cell(label(of.action), 'muted');
        }
        default: {
            return plain('');
        }
    }
}

function parts(of: readonly Part[]): string {
    return of.map((part) => (part.kind === 'chip' ? part.label : part.text)).join(' ');
}

function table(of: PageTable): Block {
    if (of.rows.length === 0) {
        return quiet(of.none);
    }
    return { columns: of.columns, kind: 'table', rows: of.rows.map((row) => row.map(drawnCell)) };
}

function fields(of: readonly { readonly label: string; readonly value: Cell }[]): Fields {
    return { fields: of, kind: 'fields' };
}

// value: the blocks that list or say, drawn as the command line draws them.
function listed(block: PageBlock): readonly Block[] {
    switch (block.kind) {
        case 'notice': {
            return [
                {
                    kind: 'lines',
                    lines: [cell(block.title, tones[block.tone]), plain(block.detail)],
                },
            ];
        }
        case 'tiles': {
            return [
                fields(
                    block.tiles.map((tile) => ({
                        label: tile.title,
                        value: plain(reading(tile.reads)),
                    })),
                ),
            ];
        }
        case 'briefs': {
            return block.briefs.length === 0
                ? [quiet(block.none)]
                : [
                      fields(
                          block.briefs.map((brief) => ({
                              label: brief.title,
                              value: plain(brief.says),
                          })),
                      ),
                  ];
        }
        case 'table': {
            return titled(block.title, table(block));
        }
        case 'cards': {
            const rows = block.cards.map((card) => [
                cell(card.label, 'strong'),
                plain(card.line),
                ...(card.badge === undefined
                    ? []
                    : [cell(card.badge.text, tones[card.badge.tone])]),
            ]);
            return titled(block.title, { columns: [], kind: 'table', rows });
        }
        case 'code': {
            const lines = block.lines.map((line) => cell(line.text, changed[line.change] ?? ''));
            return titled(block.title, { kind: 'lines', lines });
        }
        default: {
            return others(block);
        }
    }
}

// value: the blocks that hold, browse or split, drawn as the command line draws them; a kind it has no drawing for
// draws nothing.
function others(block: PageBlock): readonly Block[] {
    switch (block.kind) {
        case 'holds': {
            return titled(
                block.title,
                fields(
                    block.rows.map((row) => ({ label: row.label, value: plain(parts(row.parts)) })),
                ),
            );
        }
        case 'words': {
            return titled(block.title, { kind: 'lines', lines: [plain(block.text)] });
        }
        case 'browser': {
            const lines = block.rows.map((row) =>
                cell(`${'  '.repeat(row.deep)}${row.label}`, row.current ? 'strong' : ''),
            );
            return [
                {
                    kind: 'lines',
                    lines: block.rows.length === 0 ? [cell(block.none, 'muted')] : lines,
                },
            ];
        }
        case 'facts': {
            return titled(
                block.title,
                fields(
                    block.facts.map((fact) => ({
                        label: fact.label,
                        value: drawnCell(fact.value),
                    })),
                ),
            );
        }
        case 'split': {
            return [...block.main, ...block.side].flatMap(listed);
        }
        default: {
            return [];
        }
    }
}

// invariant: any document of blocks is drawn here, block by block in its order, with what each block holds and nothing
// more: the sentence of the page first, then each block, and the words the page says while it holds none.
export function blocks(document: Document): { readonly blocks: readonly Block[] } {
    const none = document.none ?? '';
    return {
        blocks: [
            { kind: 'heading', text: plain(document.says) },
            ...document.blocks.flatMap(listed),
            ...(document.blocks.length === 0 && none !== '' ? [quiet(none)] : []),
        ],
    };
}
