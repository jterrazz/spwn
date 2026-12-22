import { settled } from '@spwn/test/double';

import type { Key } from '../../../../../extension/key.ts';
import { commit, hooked, quiet, sleeping } from '../__setup__/nights.ts';
import type { Shelf } from '../__setup__/nights.ts';
import { admin } from '../__setup__/proofs.ts';

const again =
    'the night no longer applies new work on its own: nobody allowed it to for @studio/dev as it is shared now';
const command = 'run `spwn machinefile follow --on dev @studio/dev`';

// value: a machine whose association an older engine wrote: its file and its hour, and no word on what the night may
// apply, since the Library read no commit then.
async function older(keys: readonly Key[] = [hooked(quiet)]) {
    const shelf: Shelf = { '@studio/dev': { commit: '', text: 'words: [hello]\n' } };
    const on = await sleeping({ keys, shelf });
    await on.ask('follow', '@studio/dev', '--nightly', '03:00');
    shelf['@studio/dev'] = { commit, text: 'words: [hello]\n' };
    await on.night('2026-12-01T12:00');
    return { on, shelf };
}

describe('told', () => {
    afterEach(settled);

    test('an association from before this rule runs no new shared work, and says once how to turn it on', async () => {
        // Given - a file followed before the night asked for a word
        const { on } = await older();

        // Then - installed items move, new work waits, and the list, the needs and the journal say one command
        const nights = [await on.night('2026-12-02T03:00'), await on.night('2026-12-03T03:00')];
        expect(nights).toStrictEqual([
            [['say done'], ''],
            [['say done'], ''],
        ]);
        const left = await on.left();
        expect(left).toStrictEqual([{ key: '', says: `${again}; ${command} to turn it on again` }]);
        const needs = await on.needs();
        expect(needs).toStrictEqual([
            { repair: `${command} to turn it on again`, says: `Last night: ${again}` },
        ]);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-unpinned']);
    });

    test('that one command turns the night on again, at the hour it had, and clears the notice', async () => {
        // Given - the notice was left
        const { on } = await older();
        await on.night('2026-12-02T03:00');
        const followed = await on.ask('follow', '@studio/dev');

        // Then - the hour is kept, nothing is left, and the next night applies
        expect(followed).toContain('"nightly":"03:00"');
        expect([await on.left(), await on.needs()]).toStrictEqual([undefined, []]);
        const [ran] = await on.night('2026-12-03T03:00');
        expect(ran).toStrictEqual(['say done', 'say hello']);
    });

    test('a source that joins the chain after the follow waits for a new word', async () => {
        // Given - a night allowed for @studio alone, whose file then extends another source
        const shelf: Shelf = {
            '@other/base': { commit, text: 'words: [there]\n' },
            '@studio/dev': { commit, text: '' },
        };
        const on = await sleeping({ keys: [hooked(quiet)], shelf });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        shelf['@studio/dev'] = { commit, text: 'extends: "@other/base"\n' };

        // Then - nothing of the new source runs
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-unpinned']);
    });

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
            const says = `new work waits for you, since the night applies no file of a project: ${keys}`;
            const run = 'run `spwn machinefile apply --on dev` to review it';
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

    test('a machine that stopped following its file needs nothing for its last night', async () => {
        // Given - a notice left, then the file unfollowed
        const { on } = await older();
        await on.night('2026-12-02T03:00');
        await on.ask('unfollow', '--yes');

        // Then - nothing is asked for a file it no longer follows
        const needs = await on.needs();
        expect(needs).toStrictEqual([]);
    });
});
