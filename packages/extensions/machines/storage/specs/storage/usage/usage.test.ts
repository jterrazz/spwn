import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Context, Extension } from '@spwn/core/extension';
import { settled, ubuntu } from '@spwn/test/double';

import { Images } from '../../../__tests__/storage/images.adapter.ts';
import { context, said } from '../../../__tests__/storage/said.ts';
import { bootable } from '../../../__tests__/storage/systems.ts';
import { configuration } from '../../../contract/storage.ts';
import { Disk } from '../../../internal/application/disk.ts';
import type { Bound } from '../../../internal/application/gateway/bound.ts';

// value: a bound that never passes.
const open: Bound = (asked: Context) => [asked, () => false];

const configured: Extension = {
    configuration,
    name: 'storage',
    summary: 'How storage runs on this host.',
};

describe('usage', () => {
    afterEach(settled);

    test('testUsageCountsWhatTheConfiguredFolderKeeps: the folder the configuration names, counted in whole megabytes, a closed place failed in its own words', async () => {
        // Given - a place that keeps images in the default folder and in another, and a place that is closed
        const images = new Images({
            folders: { '.spwn/images': [3 * 1024 * 1024, 1], '/elsewhere': [1] },
        });
        const dev = newMachine('dev', configured, 'linux').on(bootable(ubuntu));

        // When - the default folder, a configured one, and the closed place are read
        const usage = new Disk({ bound: open, images });
        const byDefault = await said(usage.usage(context, dev));
        const system = bootable(ubuntu);
        const elsewhere = newMachine('dev', configured, 'linux')
            .on(system)
            .configure('images', '/elsewhere');
        const configuredFolder = await said(usage.usage(context, elsewhere));
        const closed = await said(
            new Disk({ bound: open, images: new Images({ broken: true }) }).usage(context, dev),
        );

        // Then - 4 MB in the default folder, 1 in the configured one, and the closed place fails the reading
        expect(byDefault).toStrictEqual({
            free: 24_839,
            images: 4,
            machine: 'dev',
            rebuilt: [],
            unread: [],
            used: 4748,
            volume: '/dev/root',
        });
        expect(configuredFolder).toMatchObject({ images: 1 });
        expect(closed).toBe('storage.unreadable: the images: the folder of images is closed');
    });

    test("a virtual machine keeps no images of its own: its read says none, and the host's folder is never read for it", async () => {
        // Given - a host whose folder of images keeps 4 MB, one whose folder is closed, and a virtual machine of each
        const kept = new Images({ folders: { '.spwn/images': [4 * 1024 * 1024] } });
        const closed = new Images({ broken: true });
        const guest = newMachine('dev', configured, 'linux').on(bootable(ubuntu)).hosted();

        // When - the virtual machine is read beside each host
        const beside = await said(new Disk({ bound: open, images: kept }).usage(context, guest));
        const besideClosed = await said(
            new Disk({ bound: open, images: closed }).usage(context, guest),
        );

        // Then - no images and no volume of the host, and the closed folder fails nothing
        expect(beside).not.toHaveProperty('volume');
        expect(beside).toMatchObject({ images: 0, machine: 'dev' });
        expect(besideClosed).toMatchObject({ images: 0, machine: 'dev' });
    });
});
