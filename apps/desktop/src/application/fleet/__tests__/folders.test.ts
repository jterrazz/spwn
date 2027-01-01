import { describe, expect, test } from 'vitest';

import { shortOf, titleOf } from '../folders.ts';
import type { Folder } from '../gateway.ts';

const folder = (path: string, own = false): Folder => ({
    faults: [],
    files: [],
    name: own ? 'yours' : 'lab-2',
    own,
    path,
});

describe('folders', () => {
    test('a folder is called what it is on the disk, and its path starts at the home it is in', () => {
        // Given - the person's own folder, one of their home, one beside it and one of another disk
        const folders = [
            folder('/Users/you/.local/share/spwn/library', true),
            folder('/Users/you/Work/Été de Jean'),
            folder('/Users/your/lab'),
            folder('/Volumes/Disk/lab'),
        ];

        // When - each is said
        const said = folders.map((one) => [titleOf(one), shortOf(one.path ?? '', folders)]);

        // Then - only what is below the home is shortened
        expect(said).toStrictEqual([
            ['Your folder', '~/.local/share/spwn/library'],
            ['Été de Jean', '~/Work/Été de Jean'],
            ['lab', '/Users/your/lab'],
            ['lab', '/Volumes/Disk/lab'],
        ]);
        // Then - with no folder of their own to tell the home by, the path is whole
        expect(shortOf('/Users/you/lab', [])).toBe('/Users/you/lab');
    });
});
