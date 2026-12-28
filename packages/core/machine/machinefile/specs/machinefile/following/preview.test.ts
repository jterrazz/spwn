import { settled } from '@spwn/test/double';

import { planning } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

describe('preview', () => {
    afterEach(settled);

    test('a follow preview names the old and new files, effective hour and scope without changing the machine', async () => {
        // Given - an existing association and an inherited hour in the next file
        const project = await projectOf({
            'old.yaml': '{}',
            'next.yaml': 'extends: base.yaml\nwords: [hi]',
            'base.yaml': "update-at: '03:00'",
        });
        const part = compose(project.files, [words], undefined);
        const dev = machineOf('dev', part);
        await dev.command('machinefile', 'follow', '--on', 'dev', 'old.yaml');
        const before = await dev.command('machinefile', 'list', '--on', 'dev');
        const follow = part.calls
            ?.map((bind) => bind(dev))
            .find((call) => call.meta().name === 'machinefile.follow');
        const preview = await follow?.invoke(planning(background()), '{"machinefile":"next.yaml"}');

        // Then - only the association would change
        const after = await dev.command('machinefile', 'list', '--on', 'dev');
        expect([preview, after, dev.ran]).toStrictEqual([
            {
                steps: [
                    'dev will follow next.yaml instead of old.yaml. Nightly at 03:00. The night only updates what is installed, and new work waits for you.',
                ],
                writes: ['machinefile.follows on dev'],
            },
            before,
            [],
        ]);
    });

    test('a follow preview of a shared file says the night will also apply its new work', async () => {
        // Given - a file whose whole chain is shared
        const project = await projectOf({});
        const text = new TextEncoder().encode('kind: machinefile\nwords: [hi]\n');
        const part = compose(
            project.files,
            [words],
            undefined,
            async () =>
                await Promise.resolve([text, true, 'a'.repeat(40), 'https://git.test/s'] as const),
        );
        const dev = machineOf('dev', part);
        const follow = part.calls
            ?.map((bind) => bind(dev))
            .find((call) => call.meta().name === 'machinefile.follow');
        const steps = [];
        const context = planning(background());
        for (const asked of [
            '{"machinefile":"@studio/dev","nightly":"03:00"}',
            '{"machinefile":"@studio/dev"}',
        ]) {
            steps.push(await follow?.invoke(context, asked));
        }

        // Then - it is said where an hour is set, and only there
        const writes = ['machinefile.follows on dev'];
        expect(steps).toStrictEqual([
            {
                steps: [
                    'dev will follow @studio/dev. Nightly at 03:00. The night then also applies new work from @studio, without asking you again.',
                ],
                writes,
            },
            { steps: ['dev will follow @studio/dev. No nightly update.'], writes },
        ]);
    });
});
