import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Carrier } from '../../../__tests__/machinefile/carrier.ts';
import {
    alarm,
    chores,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';

async function approved(machine: Machine): Promise<readonly [number, string, string]> {
    const shown = refusedOf(
        await machine.command('machinefile', 'apply', '--on', 'dev', '--yes', 'Machinefile'),
    );
    return await machine.command(
        'machinefile',
        'apply',
        '--on',
        'dev',
        '--yes',
        'Machinefile',
        '--seen',
        shownDigest(shown),
    );
}

async function recorded(machine: Machine): Promise<readonly Readonly<Record<string, unknown>>[]> {
    const kept = await historyOf(record, background(), machine, applies);
    return kept.map((one) => one.keys);
}

describe('waits', () => {
    afterEach(settled);

    test('testAStepThatFailsStopsWhatWaitsOnItInAnotherKey: a key is planned after what it waits on, and stopped with it', async () => {
        // Given - a key whose name comes before the key it waits on, which fails, and a key that waits on nothing
        const project = await projectOf({
            Machinefile: 'alarm: [ring]\nchores: shout\nwords: [hi]\n',
        });
        const dev = machineOf('dev', compose(project.files, [alarm, chores, words], undefined));

        // When - its plan is read, then applied
        const [, answered] = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
        const failed = await approved(dev);

        // Then - the key waited on comes first, the key that waits is said with it, the other key runs and is recorded
        expect(strict(answered, plan).steps.map((step) => step.key)).toStrictEqual([
            'chores',
            'chores',
            'alarm',
            'words',
        ]);
        expect(failed).toStrictEqual([
            1,
            '',
            'machinefile.step-failed: dev: chores: say shout (exit 1): say: a word is said, never shouted; chores: 1 step(s) after it not run; alarm: 1 step(s) not run, waiting on chores; 1 other step(s) ran',
        ]);
        expect([dev.ran, await recorded(dev)]).toStrictEqual([
            ['say shout', 'say hi'],
            [{ words: ['hi'] }],
        ]);
    });

    test('testACarriedKeyWaitsOnTheKeyItNames: its act is not carried out when the key it waits on fails', async () => {
        // Given - a key that carries its own steps and waits on a key that fails
        const project = await projectOf({ Machinefile: 'carried: [hello]\nchores: shout\n' });
        const key = new Carrier();
        const dev = machineOf(
            'dev',
            compose(project.files, [key.key(['chores']), chores], undefined),
        );

        // When - its plan is applied
        const failed = await approved(dev);

        // Then - its steps are said waiting, its act is never carried out, and it is not recorded
        expect(failed).toStrictEqual([
            1,
            '',
            'machinefile.step-failed: dev: chores: say shout (exit 1): say: a word is said, never shouted; chores: 1 step(s) after it not run; carried: 1 step(s) not run, waiting on chores',
        ]);
        expect([key.carried, await recorded(dev)]).toStrictEqual([0, []]);
    });
});
