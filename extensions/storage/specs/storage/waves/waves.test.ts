import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Context, Extension } from '@spwn/core/extension';
import { settled, ubuntu } from '@spwn/test/double';

import { configuration } from '../../../contract/storage.ts';
import { Disk } from '../../../internal/application/disk.ts';
import { Images } from '../__setup__/images.adapter.ts';
import { context } from '../__setup__/said.ts';
import { bootable } from '../__setup__/systems.ts';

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
});
