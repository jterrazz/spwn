import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../../outbound/fixture/world.ts';
import { filterOf, galleryOf, jobName } from '../shelved.ts';

const LIBRARY = libraryOf('drawn');
const ids = (entries: readonly { readonly id: string }[]): readonly string[] =>
    entries.map((one) => one.id);

describe('shelved', () => {
    test('nothing filtered, the proven jobs shelve first, then each sector of previews, the largest first', () => {
        // Given - the demo's Library, nothing filtered
        const laid = galleryOf(LIBRARY, filterOf({}));

        // Then - twelve jobs: Proven, Ops of three, then the sectors of one in their own order; four of yours
        expect(laid.kind).toBe('shelves');
        if (laid.kind !== 'shelves') {
            return;
        }
        expect(laid.count).toBe(12);
        expect(
            laid.shelves.map((shelf) => [
                shelf.sector ?? 'Proven',
                shelf.entries.length,
                shelf.span,
            ]),
        ).toStrictEqual([
            ['Proven', 5, 3],
            ['Ops', 3, 3],
            ['Dev', 1, 1],
            ['Design', 1, 1],
            ['Sales', 1, 1],
            ['Research', 1, 1],
        ]);
        expect(ids(laid.yours)).toStrictEqual(['macdev', 'bench', 'webserver', 'host']);
    });

    test('a sector shows one grid named by it and its count; a tag nothing carries shows the empty state', () => {
        // Given - the sector Design, then the tag git
        const design = galleryOf(LIBRARY, filterOf({ sector: 'Design' }));
        const git = galleryOf(LIBRARY, filterOf({ tag: 'git' }));

        // Then - one job under "Design · 1", none of yours; and the tag matches nothing
        expect(design).toMatchObject({ kind: 'filtered', title: 'Design · 1' });
        expect(
            design.kind === 'filtered' ? [ids(design.jobs), ids(design.yours)] : [],
        ).toStrictEqual([['design'], []]);
        expect(git).toStrictEqual({ kind: 'empty' });
    });

    test('a search reads the name, the sentence and the tags, the proven jobs first', () => {
        // Given - a search for "linux"
        const laid = galleryOf(LIBRARY, filterOf({ q: 'linux' }));

        // Then - the jobs heading says Jobs, and the job tagged linux comes with it
        expect(laid).toMatchObject({ kind: 'filtered', title: 'Jobs' });
        expect(laid.kind === 'filtered' ? ids(laid.jobs) : []).toStrictEqual(['webdev']);
    });

    test('on a source that serves no sector nor proof, the gallery is one grid of every Machinefile', () => {
        // Given - the Library as the engine serves it
        const laid = galleryOf(libraryOf('unserved'), filterOf({}));

        // Then - one grid, every file in it
        expect(laid.kind).toBe('all');
        expect(laid.kind === 'all' ? laid.entries.length : 0).toBe(LIBRARY.length);
    });

    test('a job is named without its computer', () => {
        // Given - three names of Machinefiles
        // Then - the computer goes, a name without it stays
        expect(jobName("Software developer's computer")).toBe('Software developer');
        expect(jobName('Customer support computer')).toBe('Customer support');
        expect(jobName('Build bench')).toBe('Build bench');
    });
});
