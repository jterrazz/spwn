import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Context, Extension } from '@spwn/core/extension';
import { settled, ubuntu } from '@spwn/test/double';

import { Images } from '../../../__tests__/storage/images.adapter.ts';
import { context, said } from '../../../__tests__/storage/said.ts';
import { bootable } from '../../../__tests__/storage/systems.ts';
import { configuration } from '../../../contract/storage.ts';
import { Disk } from '../../../internal/application/disk.ts';

const configured: Extension = {
    configuration,
    name: 'storage',
    summary: 'How storage runs on this host.',
};

describe('waves', () => {
    afterEach(settled);

    test('a disk is read in three waits of its machine, whatever it is asked, never one after the other', async () => {
        // Given - a machine that takes 20 ms for each program, and says how many waits followed one another
        const dev = newMachine('dev', configured, 'linux').on(bootable(ubuntu));
        const run = dev.run.bind(dev);
        let [under, waits, asked] = [0, 0, 0];
        Object.assign(dev, {
            run: async (...words: Parameters<typeof run>) => {
                asked += 1;
                waits += under === 0 ? 1 : 0;
                under += 1;
                await Bun.sleep(20);
                try {
                    return await run(...words);
                } finally {
                    under -= 1;
                }
            },
        });
        const disk = new Disk({
            bound: (one: Context) => [one, () => false],
            images: new Images({}),
        });

        // When - its disk is read
        await disk.usage(context, dev);

        // Then - it was asked more than three programs, in three waits at most
        expect(asked).toBeGreaterThan(3);
        expect(waits).toBeLessThanOrEqual(3);
    });

    // invariant: of several programs that fail together, the one said is the first in the order of the read, never the
    // fastest, and none is left running behind the answer.
    test('two programs that fail together say the first of the read, once every program has ended', async () => {
        // Given - a machine whose home cannot be named at once, and whose disk cannot be read 60 ms later
        const dev = newMachine('dev', configured, 'linux').on(bootable(ubuntu));
        const run = dev.run.bind(dev);
        let under = 0;
        Object.assign(dev, {
            run: async (...words: Parameters<typeof run>) => {
                const [, program] = words;
                under += 1;
                try {
                    if (program === 'df' || program === 'printenv') {
                        await Bun.sleep(program === 'df' ? 60 : 0);
                        return { errors: '', exit: 3, output: '' };
                    }
                    return await run(...words);
                } finally {
                    under -= 1;
                }
            },
        });
        const disk = new Disk({
            bound: (one: Context) => [one, () => false],
            images: new Images({}),
        });

        // When - its disk is read
        const answer = await said(disk.usage(context, dev));

        // Then - it says the disk, not the home, and nothing runs any more
        const df = typeof answer === 'string' && answer.includes('`df` answered exit 3');
        expect([df, under]).toStrictEqual([true, 0]);
    });
});
