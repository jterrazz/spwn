import { settled } from '@spwn/test/double';

import { cleared, homedWith, laid, mac, npmHome, sums } from '../../../__tests__/storage/homes.ts';
import { storage } from '../../../extension.ts';

const erase = ['storage', 'erase', '--on', mac, 'npm'];

describe('spelled', () => {
    afterEach(settled);

    afterAll(cleared);

    // invariant: a folder the disk holds under another case may be the owner's own: every way to ask its erase is
    // refused with the name found, and none is told as an erase that went well.
    test.each([
        ['with no word', erase],
        ['as a plan', [...erase, '--plan']],
        ['on its name', [...erase, '--confirm', 'npm']],
    ])(
        'an erase asked %s of a folder spelled otherwise says what was found',
        async (_how, words) => {
            // Given - a home whose disk ignores case and holds .NPM where npm's folder is written .npm
            const root = laid(npmHome);
            const before = sums(root);
            const erased: string[] = [];
            const here = await homedWith(storage(), root, () => ({
                erase: async (_context, folder) => {
                    erased.push(folder);
                    await Promise.resolve();
                },
                identity: async () =>
                    await Promise.resolve({ is: '', spelled: '.NPM', sure: true }),
            }));

            // When - it is asked
            const [exit, answered, refusal] = await here.command(...words);

            // Then - it is refused with both names and the reason, and nothing was asked to go
            expect([exit === 0, answered, erased]).toStrictEqual([false, '', []]);
            expect(refusal).toContain('storage.other-spelling: found .NPM, expected .npm');
            expect(sums(root)).toStrictEqual(before);
        },
    );

    test('a folder not there at all stays no folder to erase', async () => {
        // Given - a home whose disk holds nothing by that name
        const here = await homedWith(storage(), laid(npmHome), () => ({
            identity: async () => await Promise.resolve({ is: '', sure: true }),
        }));

        // When - its erase is planned
        const refusal = await here.command(...erase, '--plan');

        // Then - no other spelling is spoken of
        expect(refusal.join(' ')).not.toContain('storage.other-spelling');
    });
});
