import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { machineOf, projectOf } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { nights } from '../../../contract/documents.ts';

describe('reused', () => {
    afterEach(settled);

    test.each([false, true])(
        'two beats after recreating dev with a new schedule %s',
        async (scheduled) => {
            // Given - two creations of one name, each with its own history
            const project = await projectOf({ 'old.yaml': '{}', 'new.yaml': '{}' });
            const part = compose(project.files, [], undefined);
            const old = machineOf('dev', part);
            const job = part.jobs?.find((one) => one.name === 'nightly');
            const beat = async (machine: typeof old, time: string) =>
                await job?.run(background(), machine, new Date(time));
            await old.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'old.yaml',
                '--nightly',
                '03:00',
            );
            await beat(old, '2026-12-01T04:00');
            const dev = machineOf('dev', part);
            const [, answer] = await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'new.yaml',
                ...(scheduled ? ['--nightly', '05:00'] : []),
            );
            await beat(dev, '2026-12-02T04:00');
            const first = await dev.history(background(), nights);
            await beat(dev, '2026-12-02T05:01');
            const second = await dev.history(background(), nights);
            const earlier = await old.history(background(), nights);

            // Then - only the replacement's schedule can advance its history
            expect(earlier.join('')).toContain('03:00');
            expect(answer).not.toContain('old.yaml');
            expect([
                answer.includes('nightly'),
                first.length,
                second.length,
                first.join('').includes('2026-12-01T05:00'),
                second.join('').includes('2026-12-02T05:00'),
            ]).toStrictEqual(scheduled ? [true, 1, 1, true, true] : [false, 0, 0, false, false]);
        },
    );
});
