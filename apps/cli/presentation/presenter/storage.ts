import { cell, plain } from '../ui/view.ts';
import type { Block, View } from '../ui/view.ts';
import { held, list, text } from './read.ts';

// value: megabytes as a person reads them, in gigabytes to a tenth, as the Storage page says them.
export function gigabytes(document: unknown, key: string): string {
    const megabytes = held(document, key);
    const counted = typeof megabytes === 'number' ? megabytes : 0;
    return `${String(Math.round((counted / 1024) * 10) / 10)} GB`;
}

// value: why a folder was not sized, in the words the Storage page says it in, by the word of the document; a word of
// none of them is said with its dashes as spaces.
const whys: Readonly<Record<string, string>> = {
    'too-slow': 'too slow to size',
    unreadable: 'not read',
};

function why(word: string): string {
    return whys[word] ?? word.replaceAll('-', ' ');
}

// value: why an image fetched is still here, and what frees it, as the engine says it.
function leftWhy(image: unknown, program: string): string {
    const stays = held(image, 'stays');
    return typeof stays === 'string'
        ? stays
        : `nothing uses it: \`${program} storage free --folder images\` deletes it`;
}

// value: what the images of the host take, and beside it what a free gives back of it now, or that none does and what
// names them; images that could not be read are said so, never 0.
function imaged(document: unknown, program: string): string {
    const [images, fetched] = [held(document, 'images'), held(document, 'fetched')];
    if (images === undefined) {
        return 'not read';
    }
    const [size, unsized] = [held(fetched, 'size'), held(fetched, 'unsized')];
    const missed = typeof unsized === 'number' ? `${String(unsized)} not sized` : '';
    const said = [images === 0 && missed !== '' ? '' : gigabytes(document, 'images'), missed]
        .filter((part) => part !== '')
        .join(', and ');
    const frees = held(fetched, 'frees');
    if (typeof frees !== 'number' || (size === 0 && missed === '')) {
        return said;
    }
    return frees === 0
        ? `${said}: none to free now, \`${program} images list\` names those in use`
        : `${said}: \`${program} storage free --folder images\` frees ${gigabytes(fetched, 'frees')} of it`;
}

// invariant: what a machine keeps is said with its unit: its disk used and free, the images the host keeps, then each
// folder its tools rebuild with its size, and each folder not sized with why, and each fetched image left with why.
export function stored(document: unknown, program: string): View {
    const rebuilt = list(document, 'rebuilt').map((one) => [
        cell(text(one, 'plugin'), 'strong'),
        plain(text(one, 'goes')),
        cell(gigabytes(one, 'size'), 'muted'),
    ]);
    const unread = list(document, 'unread').map((one) => [
        cell(text(one, 'folder'), 'strong'),
        cell(why(text(one, 'why')), 'muted'),
    ]);
    const left = list(document, 'left').map((one) => [
        cell(text(one, 'source'), 'strong'),
        cell(held(one, 'size') === undefined ? '' : gigabytes(one, 'size'), 'muted'),
        plain(leftWhy(one, program)),
    ]);
    const blocks: Block[] = [
        {
            fields: [
                { label: 'machine', value: cell(text(document, 'machine'), 'strong') },
                { label: 'used', value: plain(gigabytes(document, 'used')) },
                { label: 'free', value: plain(gigabytes(document, 'free')) },
                { label: 'images', value: plain(imaged(document, program)) },
            ],
            kind: 'fields',
        },
        ...(rebuilt.length === 0
            ? []
            : [{ columns: ['plugin', 'goes', 'size'], kind: 'table' as const, rows: rebuilt }]),
        ...(unread.length === 0
            ? []
            : [{ columns: ['not sized', 'why'], kind: 'table' as const, rows: unread }]),
        ...(left.length === 0
            ? []
            : [{ columns: ['fetched image', 'size', 'why'], kind: 'table' as const, rows: left }]),
    ];
    return { blocks };
}

// value: what a free leaves on a machine's disk, with its unit.
export function freed(document: unknown): View {
    return {
        blocks: [
            {
                fields: [
                    { label: 'machine', value: cell(text(document, 'machine'), 'strong') },
                    { label: 'free', value: plain(gigabytes(document, 'free')) },
                ],
                kind: 'fields',
            },
        ],
    };
}
