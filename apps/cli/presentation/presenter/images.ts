import { cell, plain } from '../ui/view.ts';
import type { View } from '../ui/view.ts';
import { held, text } from './read.ts';
import { gigabytes } from './storage.ts';

// invariant: an image deleted says what became of the copy downloaded for it: how much went, or why it stays, who holds
// it and what frees it. With no such copy here it says the image alone.
export function deleted(document: unknown): View {
    const download = held(document, 'download');
    const stays = text(download, 'stays');
    const size =
        held(download, 'size') === undefined ? 'size not known' : gigabytes(download, 'size');
    const said = stays === '' ? `freed, ${size}` : `kept, ${size}: ${stays}`;
    return {
        blocks: [
            {
                fields: [
                    { label: 'deleted', value: cell(text(document, 'name'), 'strong') },
                    ...(download === undefined ? [] : [{ label: 'download', value: plain(said) }]),
                ],
                kind: 'fields',
            },
        ],
    };
}
