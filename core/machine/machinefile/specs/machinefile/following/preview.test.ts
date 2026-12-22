import { settled } from '@spwn/test/double';

import { planning } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { machineOf, projectOf, words } from '../__setup__/proofs.ts';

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
                steps: ['dev will follow next.yaml instead of old.yaml. Nightly at 03:00.'],
                writes: ['machinefile.follows on dev'],
            },
            before,
            [],
        ]);
    });
});
