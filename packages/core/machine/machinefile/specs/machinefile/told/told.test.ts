import { settled } from '@spwn/test/double';

import { hooked, quiet, sleeping } from '../../../__tests__/machinefile/nights.ts';
import { admin } from '../../../__tests__/machinefile/proofs.ts';

describe('told', () => {
    afterEach(settled);

    test.each([
        ['say', 'words: [hello]\n', 'words'],
        ['admin', 'words: [hello]\nadmin: git\n', 'admin, words'],
    ])(
        'new work of a project file (%s) waits, said once with its command',
        async (_, text, keys) => {
            // Given - a project file with work nobody applied
            const on = await sleeping({
                files: { Machinefile: text },
                keys: [hooked(quiet), admin],
            });
            await on.ask('follow', 'Machinefile', '--nightly', '03:00');
            await on.night('2026-12-01T12:00');

            // Then - no failure, and the same words wait in the list and the needs
            const nights = [await on.night('2026-12-02T03:00'), await on.night('2026-12-03T03:00')];
            expect(nights).toStrictEqual([
                [['say done'], ''],
                [['say done'], ''],
            ]);
            const says = `new work from the file of your project waits for you: ${keys}`;
            const run = 'run `spwn-next machinefile apply --on dev` to review it';
            const left = await on.left();
            expect(left).toStrictEqual([{ key: '', says: `${says}; ${run}` }]);
            const needs = await on.needs();
            expect(needs).toStrictEqual([{ repair: run, says: `Last night: ${says}` }]);
            expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-waits']);
        },
    );

    test('applying that work by day clears the notice, and a quiet project night leaves none', async () => {
        // Given - work that waited, then a person who applies it
        const on = await sleeping({
            files: { Machinefile: 'words: [hello]\n' },
            keys: [hooked(quiet)],
        });
        await on.ask('follow', 'Machinefile', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');
        const plan = await on.ask('plan');
        const seen = /"digest":"(?<digest>[^"]+)"/u.exec(plan)?.groups?.digest ?? '';
        await on.ask('apply', '--seen', seen, '--yes');

        // Then - it is no longer said, and the next night has nothing to say
        const left = await on.left();
        expect(left).toBeUndefined();
        await on.night('2026-12-03T03:00');
        expect([await on.left(), on.journal.length]).toStrictEqual([undefined, 1]);
    });

    test('turning the night off by day answers what it left', async () => {
        // Given - work that waited, then a person who wants no night
        const on = await sleeping({
            files: { Machinefile: 'words: [hello]\n' },
            keys: [hooked(quiet)],
        });
        await on.ask('follow', 'Machinefile', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');
        await on.ask('follow', 'Machinefile', '--no-nightly');

        // Then - no need stays that no later night would replace
        expect([await on.left(), await on.needs()]).toStrictEqual([undefined, []]);
    });

    test('a machine that stopped following its file needs nothing for its last night', async () => {
        // Given - a notice left, then the file unfollowed
        const on = await sleeping({
            files: { Machinefile: 'words: [hello]\n' },
            keys: [hooked(quiet)],
        });
        await on.ask('follow', 'Machinefile', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');
        const before = await on.needs();
        await on.ask('unfollow', '--yes');

        // Then - nothing is asked for a file it no longer follows
        const needs = await on.needs();
        expect([before, needs]).toStrictEqual([[expect.anything()], []]);
    });
});
