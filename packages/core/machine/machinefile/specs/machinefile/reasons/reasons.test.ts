import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { silent } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { commit, hooked, quiet, sleeping } from '../../../__tests__/machinefile/nights.ts';
import type { Shelf } from '../../../__tests__/machinefile/nights.ts';
import { admin, chores } from '../../../__tests__/machinefile/proofs.ts';

const broken = defineKey({
    name: 'broken',
    plan: async () => await Promise.reject(new Error('the disk is gone')),
    wanted: wire.text(),
});

const mute = defineKey({
    name: 'mute',
    plan: async () =>
        await Promise.reject(new Error('read the lists', { cause: silent.of('dev') })),
    wanted: wire.text(),
});

const shared = (text: string): Shelf => ({ '@studio/dev': { commit, text } });

describe('reasons', () => {
    afterEach(settled);

    test.each([
        ['a step fails', 'chores: shout\n', 'machinefile.step-failed', 'a step did not succeed'],
        [
            'a key cannot be planned',
            'broken: now\n',
            'machinefile.key-refused',
            'what the file asks under a key could not be planned',
        ],
        [
            'the machine answers nothing',
            'mute: now\n',
            'failure.silent',
            "the machine's agent answered no command",
        ],
    ])('when %s, the list, the needs and the journal say so', async (_, text, code, says) => {
        // Given - a night allowed to apply a file that cannot be carried out
        const on = await sleeping({ keys: [chores, broken, mute], shelf: shared(text) });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');

        // Then - the reason outlives the beat, with the command to read what is left
        const [, thrown] = await on.night('2026-12-02T03:00');
        const left = JSON.stringify(await on.left());
        expect(left).toContain(`Spwn stopped before the end: ${says}`);
        expect(left).toMatch(
            /run `spwn-next machinefile plan --on dev` by day to see what is left/u,
        );
        expect(JSON.stringify(await on.needs())).toContain(
            `Last night: Spwn stopped before the end: ${says}`,
        );
        expect([thrown.includes(code), left.includes(code), on.journal]).toStrictEqual([
            true,
            false,
            [`machinefile.nightly dev ${code}`],
        ]);
    });

    test('a source that moves during the night stops it with its reason', async () => {
        // Given - a commit that changes once the update ran
        const shelf = shared('words: [hello]\n');
        let moves = false;
        const key = hooked(async (at) => {
            if (moves && at === 'update run') {
                shelf['@studio/dev'] = { commit: 'b'.repeat(40), text: 'words: [there]\n' };
            }
            await Promise.resolve();
        });
        const on = await sleeping({ keys: [key], shelf });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        moves = true;

        // Then - neither revision is applied, and the reason stays
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
        expect(JSON.stringify(await on.left())).toContain(
            'the file or the machine changed while Spwn worked',
        );
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.plan-changed']);
    });

    test('admin work the night refuses is left by its key and written in the journal', async () => {
        // Given - a shared file whose plan needs the rights of an administrator
        const on = await sleeping({ keys: [admin], shelf: shared('admin: git\n') });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');

        // Then - each admin step is said, and the refusal is a line
        expect(JSON.stringify(await on.left())).toContain(
            'install git as root: it needs an administrator',
        );
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-refused']);
    });

    test('a night interrupted twice is said once it is given up, and each cut is a line', async () => {
        // Given - a night whose context ends while its updater runs, twice
        let cut: (() => void) | undefined;
        const key = hooked(async (at) => {
            if (at === 'update run') {
                cut?.();
            }
            await Promise.resolve();
        });
        const on = await sleeping({ keys: [key], shelf: shared('words: [hello]\n') });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        for (const when of ['2026-12-02T03:00', '2026-12-02T03:01']) {
            const [context, end] = withCancel(background());
            cut = end;
            await on.night(when, context);
        }
        cut = undefined;

        // Then - the next beat runs nothing, says why, and does not say it again
        const beats = [await on.night('2026-12-02T03:02'), await on.night('2026-12-02T03:03')];
        expect(beats).toStrictEqual([
            [[], ''],
            [[], ''],
        ]);
        const left = await on.left();
        expect(left).toStrictEqual([
            {
                key: '',
                says: 'Spwn was interrupted twice and left the work for you; run `spwn-next machinefile plan --on dev` by day to see what is left',
            },
        ]);
        const line = 'machinefile.nightly dev machinefile.night-cut';
        expect(on.journal).toStrictEqual([line, line]);
    });

    test('a journal that cannot be written hides neither the reason nor the failure', async () => {
        // Given - a night that fails while the journal refuses its line
        const on = await sleeping({
            keep: async () => {
                await Promise.reject(new Error('the journal is full'));
            },
            keys: [hooked(quiet), chores],
            shelf: shared('chores: shout\n'),
        });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');

        // Then - the beat throws the step's failure, and the list keeps it
        const [, thrown] = await on.night('2026-12-02T03:00');
        expect(thrown).toContain('machinefile.step-failed');
        expect(JSON.stringify(await on.left())).toContain('a step did not succeed');
    });
});
