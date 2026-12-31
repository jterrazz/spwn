import { settled } from '@spwn/test/double';

import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
} from '../../../__tests__/machinefile/proofs.ts';
import { following } from '../../../__tests__/machinefile/updating.ts';
import { compose } from '../../../composition.ts';

// value: a machine that follows a file of one key, whose update is the one given.
async function broken(update: () => Promise<Prepared>): Promise<ReturnType<typeof machineOf>> {
    const key = defineKey({
        name: 'broken',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
    });
    const project = await projectOf({ Machinefile: 'broken: hello\n' });
    const dev = machineOf('dev', compose(project.files, [moving(key, update)], undefined));
    await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    return dev;
}

describe('updating', () => {
    afterEach(settled);

    // invariant: `machinefile update` hands a key that carries out its own update the one plan it answers: its steps are
    // shown with their digest, and its act runs them once that digest is given back, admin steps included by day, each
    // through the plan's one authorization.
    test('an update by day shows the steps a key carries out itself, then runs them under their digest', async () => {
        // Given - a machine that follows a file holding the key
        const { dev, held } = await following('apps: all\n');

        // When - the update is asked with no digest, then with the digest it showed
        const shown = refusedOf(await dev.command('machinefile', 'update', '--on', 'dev', '--yes'));
        const ran = refusedOf(
            await dev.command(
                'machinefile',
                'update',
                '--on',
                'dev',
                '--seen',
                shownDigest(shown),
                '--yes',
            ),
        );

        // Then - shown first, the tool moved as the user, the package through the one authorization, which named it
        expect(shown).toContain('machinefile.unseen');
        expect(ran).toBe('');
        expect(dev.ran.filter((line) => line.startsWith('move'))).toStrictEqual(['move tool']);
        expect([held.asked, held.ran]).toStrictEqual([
            [['apps: move the package (move package)']],
            ['move package'],
        ]);
    });

    test('an update that cannot be read, or that stops on the way, says so and is no success', async () => {
        // Given - an update that cannot be prepared, and one whose carry fails
        const unread = await broken(
            async () => await Promise.reject(new Error('the archive could not be read')),
        );
        const stopped = await broken(
            async () =>
                await Promise.resolve({
                    carry: async () =>
                        await Promise.resolve([[], new Error('transfer failed')] as const),
                    removes: [],
                    steps: [writes('move the installed tool', ['move'])],
                }),
        );

        // When - each is run by hand, the second under the digest it showed
        const update = ['machinefile', 'update', '--on', 'dev', '--yes'];
        const first = refusedOf(await unread.command(...update));
        const seen = shownDigest(refusedOf(await stopped.command(...update)));
        const second = refusedOf(await stopped.command(...update, '--seen', seen));

        // Then - each names its reason, and nothing ran
        expect(first).toContain('machinefile.key-refused: broken: the archive could not be read');
        expect(second).toContain('machinefile.step-failed');
        expect(second).toContain('transfer failed');
        expect([unread.ran, stopped.ran]).toStrictEqual([[], []]);
    });
});
