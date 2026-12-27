import { soundBriefs, soundNotice, soundTable, soundTiles } from './blocks.ts';
import type { Briefs, Notice, Table, Tiles } from './blocks.ts';
import { soundButton } from './button.ts';
import { soundCards, soundStamp } from './cards.ts';
import type { Cards } from './cards.ts';
import { soundFacts, soundList, soundShares } from './facts.ts';
import type { Facts, List, Shares } from './facts.ts';
import { firstOf, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { soundCode, soundHolds, soundWords } from './files.ts';
import type { Code, Holds, Words } from './files.ts';
import { soundForm } from './form.ts';
import type { Form } from './form.ts';
import { soundTwig } from './tree.ts';
import type { Browser, Panel } from './tree.ts';
import { soundSteps } from './walk.ts';
import type { Steps } from './walk.ts';

// value: one block of a page, of a closed list of fifteen.
export type Block =
    | Briefs
    | Browser
    | Cards
    | Code
    | Facts
    | Form
    | Holds
    | List
    | Notice
    | Shares
    | Split
    | Steps
    | Table
    | Tiles
    | Words;

// value: the kinds of block a document may hold, by the word each says: the one list every face draws from.
export const kinds: readonly string[] = [
    'notice',
    'tiles',
    'briefs',
    'table',
    'cards',
    'code',
    'holds',
    'words',
    'browser',
    'facts',
    'split',
    'steps',
    'form',
    'shares',
    'list',
];

// value: main blocks beside side ones.
export type Split = {
    readonly kind: 'split';
    readonly main: readonly Block[];
    readonly side: readonly Block[];
};

export function split(given: Init<Split> = {}): Split {
    return wired({ kind: 'split', main: [], side: [], ...given });
}

export function soundBlocks(blocks: readonly Block[]): string {
    return firstOf(blocks.map((one) => soundBlock(one)));
}

function soundPanel(held: Panel): string {
    return firstOf([
        firstOf(held.actions.map((one) => soundButton(one))),
        soundStamp(held.badge),
        soundBlocks(held.blocks),
    ]);
}

function soundBrowser(held: Browser): string {
    if (held.none === '' || held.sought.label === '') {
        return 'a tree does not say what it says when no row is left, or what is sought in it';
    }
    const said = firstOf(held.rows.map((row) => soundTwig(row)));
    return said === '' ? soundPanel(held.beside) : said;
}

// invariant: each of them is sound before it is sent: it says its title, but cards, which may stand with none and no
// head; a tree or an empty list says what it says when it holds nothing, a line is added, changed or plain, a row of
// a tree is no deeper than a file, an item of a list says its words under one of the tones, and what a block holds is
// sound in turn.
function soundWider(
    held: Browser | Cards | Code | Facts | Form | Holds | List | Split | Words,
): string {
    switch (held.kind) {
        case 'browser': {
            return soundBrowser(held);
        }
        case 'cards': {
            return soundCards(held);
        }
        case 'code': {
            return soundCode(held);
        }
        case 'facts': {
            return soundFacts(held);
        }
        case 'form': {
            return soundForm(held);
        }
        case 'holds': {
            return soundHolds(held);
        }
        case 'list': {
            return soundList(held);
        }
        case 'split': {
            return firstOf([soundBlocks(held.main), soundBlocks(held.side)]);
        }
        default: {
            return soundWords(held);
        }
    }
}

export function soundBlock(held: Block): string {
    switch (held.kind) {
        case 'briefs': {
            return soundBriefs(held);
        }
        case 'notice': {
            return soundNotice(held);
        }
        case 'shares': {
            return soundShares(held);
        }
        case 'steps': {
            return soundSteps(held);
        }
        case 'table': {
            return soundTable(held);
        }
        case 'tiles': {
            return soundTiles(held);
        }
        default: {
            return soundWider(held);
        }
    }
}
