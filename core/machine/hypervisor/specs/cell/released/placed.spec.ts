import { unplaced } from '../../../contract/modes.ts';
import { summed } from '../../../internal/infrastructure/tart/installed.ts';
import { placedFrom, release } from '../../__setup__/released.ts';
import { integration } from '../cell.specification.ts';

describe('placed', () => {
    test('a gzipped release is unpacked by the real tar from the file it was fetched to, and its program placed', async () => {
        // Given - a gzipped release pinned by its sum, fetched to its file in a cell and unpacked by the cell's `tar`
        const archive = release('a program\n');
        const result = await integration.call(async ({ cell }) => await placedFrom(cell, archive));

        // Then - the program is placed whole and runnable, its sum recorded beside it, and the archive taken away
        expect(result.value).toStrictEqual({
            archive: false,
            code: '',
            folder: true,
            program: 'a program\n',
            runs: true,
            sum: summed(new TextEncoder().encode('a program\n')),
        });
    });

    test('a gzipped release whose program is cut short is unplaced by the real tar, and nothing lands', async () => {
        // Given - the first half of a gzipped release, pinned by its own sum, so the sum holds and the unpack fails
        const whole = release('a program\n');
        const cut = whole.slice(0, Math.floor(whole.length / 2));
        const result = await integration.call(async ({ cell }) => await placedFrom(cell, cut));

        // Then - it is unplaced, and no folder `tart` is left
        expect(result.value).toStrictEqual({
            archive: false,
            code: unplaced.code,
            folder: false,
            program: '',
            runs: false,
            sum: '',
        });
    });
});
