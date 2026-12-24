import type { Files } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { listed, takesOf } from '../../../internal/infrastructure/tart/system.ts';

// value: what `tart list --format json` writes of a guest, with what it says it takes.
const guest = (name: string, more: object) => ({
    Disk: 50,
    Name: name,
    Running: false,
    Source: 'local',
    ...more,
});

describe('taken', () => {
    test('a guest says what it takes of the disk, in megabytes, and one tart did not count says nothing', () => {
        // Given - three guests: one of 30 GB, one tart rounds to 0, and one an older tart says no size of
        const output = JSON.stringify([
            guest('macos', { Size: 30 }),
            guest('small', { Size: 0 }),
            guest('unsaid', {}),
        ]);

        // When - they are read
        const guests = listed(output);

        // Then - 30,000,000,000 bytes are 28,610 MB, and the two others are left out, never 0
        expect(guests).toStrictEqual([
            { disk: 50, name: 'macos', running: false, taken: 28_610 },
            { disk: 50, name: 'small', running: false },
            { disk: 50, name: 'unsaid', running: false },
        ]);
    });

    test('the disk of a guest is asked what it takes, and one that cannot be read says nothing', async () => {
        // Given - a folder of machines that holds the disk of dev alone, of 5,299,503,104 bytes
        const files: Pick<Files, 'fileTakes'> = {
            fileTakes: async (_context, name) =>
                name === 'vms/vms/dev/disk.img'
                    ? await Promise.resolve(5_299_503_104)
                    : await Promise.reject(new Error('system.no-file')),
        };

        // When - dev and lab are asked
        const asked = await Promise.all(
            ['dev', 'lab'].map(async (name) => await takesOf(background(), files, name)),
        );

        // Then - dev in megabytes, and nothing of lab
        expect(asked).toStrictEqual([5054, undefined]);
    });
});
