import { newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { rebuilt } from '../../../contract/acts.ts';
import { storage } from '../../../extension.ts';

const pattern = /[*?[\]{}~$`\\"']/u;

describe('free', () => {
    afterEach(settled);

    test('testAFreeRemovesTheFoldersItNamesAndMatchesNoPattern: each folder of the table handed as a word of its own below the home, and no pattern', async () => {
        // Given - the table of what a free empties, and a machine that answers nothing it was not told
        const dev = newMachine('dev', storage());

        // When - the machine is freed
        await dev.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the table names plain paths below the home, and the free ran named each as a word, matching no pattern
        expect(rebuilt.length).toBeGreaterThan(0);
        expect(
            rebuilt.filter(
                (folder) =>
                    folder === '' ||
                    pattern.test(folder) ||
                    folder.startsWith('/') ||
                    folder.split('/').includes('..'),
            ),
        ).toStrictEqual([]);
        const [freed = ''] = dev.ran;
        expect(
            rebuilt.filter(
                (folder) => !freed.endsWith(` ${folder}`) && !freed.includes(` ${folder} `),
            ),
        ).toStrictEqual([]);
        expect(/[*?[]/u.test(freed)).toBe(false);
    });
});
