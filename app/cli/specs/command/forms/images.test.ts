import { describe, expect, test } from 'vitest';

import { pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

function said(call: string, document: unknown): string {
    const view = present(call, document, 'spwn-next');
    return view === undefined ? 'undrawn' : write(pipe, view);
}

describe('images', () => {
    test.each([
        [undefined, ''],
        [{ size: 5000 }, 'download\tfreed, 4.9 GB\n'],
        [{}, 'download\tfreed, size not known\n'],
        [
            { size: 5000, stays: 'dev may share its disk' },
            'download\tkept, 4.9 GB: dev may share its disk\n',
        ],
    ])('an image deleted says what became of its download, %o', (download, line) => {
        // Given - the answer of a delete
        const document = { name: 'macos', ...(download === undefined ? {} : { download }) };

        // Then - its name, and how much went or why it stays
        expect(said('images.delete', document)).toBe(`deleted\tmacos\n${line}`);
    });

    test('each fetched image left says why it is here, and what frees it', () => {
        // Given - one free to go, one held by a machine, and one Spwn did not fetch that a machine shares
        const more = [
            { ours: true, size: 5000 },
            { machines: ['dev'], ours: true, stays: 'dev may share its disk' },
            { machines: ['dev'], ours: false, stays: 'delete the folder ~/kept' },
        ];
        const left = more.map((one) => ({ ...one, source: 'a' }));

        // When - the storage is shown
        const lines = said('storage.show', { left, machine: 'This Mac' }).split('\n');

        // Then - each with its reason
        expect(lines.filter((line) => line.startsWith('a\t'))).toStrictEqual([
            'a\t4.9 GB\tnothing uses it: `spwn-next storage free --folder images` deletes it',
            'a\t\tdev may share its disk',
            'a\t\tdelete the folder ~/kept',
        ]);
    });
});
