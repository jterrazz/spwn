import { listed } from '../../../internal/infrastructure/tart/system.ts';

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
});
