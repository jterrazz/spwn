import { settled } from '@spwn/test/double';

import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { machineOf, projectOf, refusedOf, shownDigest } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

const owner = defineKey({
    name: 'apps',
    items: (wanted: string) => [wanted],
    wanted: wire.text(),
    prepare: async () => await Promise.resolve({ steps: [], removes: [] }),
});

describe('overlap', () => {
    afterEach(settled);

    test('a slow update blocks only its own machine', async () => {
        // Given - two machines that follow one file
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
        const update = async (machine: typeof dev, ...seen: readonly string[]) =>
            await machine.command(
                'machinefile',
                'update',
                '--on',
                machine.name(),
                '--yes',
                ...seen,
            );
        const seen = [];
        for (const machine of [dev, lab]) {
            await machine.command('machinefile', 'follow', '--on', machine.name(), 'Machinefile');
            seen.push(shownDigest(refusedOf(await update(machine))));
        }
        const [ofDev = '', ofLab = ''] = seen;

        // When - a second update is asked of the slow machine, and one of the other
        const first = update(dev, '--seen', ofDev);
        await entered.promise;
        const second = refusedOf(await update(dev, '--seen', ofDev));
        const [other] = await update(lab, '--seen', ofLab);
        const during = [...ran];
        release.resolve(undefined);
        const [ended] = await first;

        // Then - lab finished before dev, whose second update was refused, and nobody ran twice
        expect(second).toBe('machinefile.applying: dev: an update runs on it now');
        expect([other, ended, during, ran]).toStrictEqual([
            0,
            0,
            ['dev', 'lab'],
            ['dev', 'lab'],
        ]);
    });
});
