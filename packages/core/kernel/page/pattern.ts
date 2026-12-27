import { bracketed, quoted } from './fields.ts';

// value: the layout a page is drawn in, one of six: what holds its blocks, and in which order a face places them.
// `dashboard` is a notice, a row of tiles, then sections: the overview of a space, and a domain read as figures;
// `table`, a notice, then one table: a list of things of one noun; `object`, one thing, with its state and its
// commands at its head: a machine, an agent, a plugin; `gallery`, cards to pick from: what a store offers;
// `document`, an outline, then what is read: a file of the owner, a page of a wiki; `settings`, sections of what the
// owner changes.
export type Pattern = 'dashboard' | 'document' | 'gallery' | 'object' | 'settings' | 'table';

// value: the six patterns, in the order they were accepted.
export const patterns: readonly Pattern[] = [
    'dashboard',
    'table',
    'object',
    'gallery',
    'document',
    'settings',
];

const held: Readonly<Record<Pattern, readonly string[]>> = {
    dashboard: ['notice', 'tiles', 'briefs', 'table', 'cards', 'split', 'shares'],
    document: ['notice', 'browser', 'code', 'words'],
    gallery: ['notice', 'cards'],
    object: [
        'notice',
        'tiles',
        'briefs',
        'table',
        'facts',
        'holds',
        'cards',
        'code',
        'words',
        'list',
        'split',
        'form',
    ],
    settings: ['notice', 'facts', 'words', 'list', 'form'],
    table: ['notice', 'table'],
};

function known(pattern: string): pattern is Pattern {
    return patterns.some((one) => one === pattern);
}

// value: the kinds of block a pattern holds at the top of its page; none for a word that is no pattern.
export function holds(pattern: string): readonly string[] {
    return known(pattern) ? [...held[pattern]] : [];
}

// invariant: a pattern refuses a block it does not hold, in a sentence, before the document is sent: a table page
// never grows a row of tiles, and a page says one of the six.
export function fitting(pattern: string, blocks: readonly { readonly kind: string }[]): string {
    if (!known(pattern)) {
        return `the pattern ${quoted(pattern)} is none of ${bracketed(patterns)}`;
    }
    const allowed = held[pattern];
    const at = blocks.findIndex((one) => !allowed.includes(one.kind));
    const stray = blocks[at];
    if (stray !== undefined) {
        return `block ${at + 1} is a ${stray.kind}, which the pattern ${pattern} does not hold: it holds ${bracketed(allowed)}`;
    }
    const tables = blocks.filter((one) => one.kind === 'table').length;
    return pattern === 'table' && tables > 1
        ? `the pattern ${pattern} holds one table, and the page has ${tables}`
        : '';
}
