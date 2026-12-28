import { settled } from '@spwn/test/double';

import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { machineOf, projectOf } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

const owner = defineKey({
    name: 'apps',
    items: (wanted: string) => [wanted],
    wanted: wire.text(),
    prepare: async () => await Promise.resolve({ steps: [], removes: [] }),
});

describe('overlap', () => {
    afterEach(settled);

    test('a slow update blocks only its own machine and a backward clock never repeats it', async () => {
        // Given - two machines scheduled together
        const entered = Promise.withResolvers<undefined>();
        const release = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const key = moving(
            owner,
            async (_context, machine) =>
                await Promise.resolve({
                    steps: [writes('move', ['move'])],
                    removes: [],
                    carry: async () => {
                        ran.push(machine.name());
                        if (machine.name() === 'dev') {
                            entered.resolve(undefined);
                            await release.promise;
                        }
                        return [[{ does: 'move', output: '' }], undefined] as const;
                    },
                }),
        );
        const project = await projectOf({ Machinefile: 'apps: one' });
        const part = compose(project.files, [key], undefined);
        const dev = machineOf('dev', part);
        const lab = machineOf('lab', part);
        const job = part.jobs?.find((one) => one.name === 'nightly');
        const beat = async (machine: typeof dev, day: string) =>
            await job?.run(background(), machine, new Date(`2026-12-${day}T03:00`));
        for (const machine of [dev, lab]) {
            await machine.command(
                'machinefile',
                'follow',
                '--on',
                machine.name(),
                'Machinefile',
                '--nightly',
                '03:00',
            );
            await beat(machine, '01');
        }

        // When - a second beat overlaps the slow one, and time then goes backward
        const first = beat(dev, '02');
        await entered.promise;
        await beat(dev, '02');
        await beat(lab, '02');
        const during = [...ran];
        release.resolve(undefined);
        await first;
        await beat(dev, '01');
        await beat(dev, '02');

        // Then - lab finished before dev and nobody ran twice
        expect([during, ran]).toStrictEqual([
            ['dev', 'lab'],
            ['dev', 'lab'],
        ]);
    });
});
