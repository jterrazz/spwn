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

// value: why an image fetched is still here, and what frees it, in the words the Storage page says it in.
function leftWhy(image: unknown, program: string): string {
    const machines = held(image, 'machines');
    if (!Array.isArray(machines)) {
        return held(image, 'ours') === true
            ? `nothing uses it: \`${program} storage free --folder images\` deletes it`
            : 'Spwn cannot tell who fetched it';
    }
    const names = machines.join(', ');
    return machines.length === 0
        ? 'a machine may share its disk, and Spwn could not read which'
        : `${names} may share its disk; it can go once ${machines.length === 1 ? names : 'each'} is deleted`;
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
                { label: 'images', value: plain(gigabytes(document, 'images')) },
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
