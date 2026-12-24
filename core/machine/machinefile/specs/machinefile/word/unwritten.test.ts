import { settled } from '@spwn/test/double';

import { commit, hooked, quiet, sleeping } from '../__setup__/nights.ts';
import type { Shelf, Sleeping } from '../__setup__/nights.ts';
import { fails } from '../__setup__/proofs.ts';

const shelf = (): Shelf => ({
    '@studio/dev': { commit, from: 'https://git.test/studio', text: 'words: [hello]\n' },
});

// value: the next write of one history of the machine refused, as a full disk refuses it, and every other kept.
function refusing(on: Sleeping, history: string): void {
    const { remember } = on.dev;
    let left = 1;
    Object.defineProperty(on.dev, 'remember', {
        value: async (...said: Parameters<typeof remember>) => {
            if (said[1] === history && left > 0) {
                left -= 1;
                throw new Error('the disk is full');
            }
            await remember(...said);
        },
    });
}

describe('unwritten', () => {
    afterEach(settled);

    test.each([
        ['follows', []],
        ['shares', ['say done']],
    ])('a follow whose write of `%s` fails allows nothing', async (history, runs) => {
        // Given - a follow cut short by a failed write
        const on = await sleeping({ keys: [hooked(quiet)], shelf: shelf() });
        refusing(on, history);
        const said = await on.ask('follow', '@studio/dev', '--nightly', '03:00').catch(fails);
        await on.night('2026-12-01T12:00');

        // Then - the night adds nothing nobody allowed
        const [ran] = await on.night('2026-12-02T03:00');
        expect(said).toContain('disk is full');
        expect(ran).toStrictEqual(runs);
    });
});
