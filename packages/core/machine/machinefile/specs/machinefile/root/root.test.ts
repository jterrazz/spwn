import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Carrier } from '../../../__tests__/machinefile/carrier.ts';
import {
    admin,
    greeting,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { Held } from '../../../__tests__/machinefile/root.adapter.ts';
import { compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';

async function digestOf(machine: Machine): Promise<string> {
    const [exit, answered, refused] = await machine.command(
        'machinefile',
        'plan',
        '--on',
        'dev',
        'Machinefile',
    );
    if (exit !== 0) {
        throw new Error(`the plan: exit ${String(exit)}: ${refused}`);
    }
    return strict(answered, plan).digest;
}

describe('root', () => {
    afterEach(settled);

    test('testAnApplyRunsOnlyThePlanThatWasRead: a plan changed since it was read is refused before any step and before the rights are asked', async () => {
        // Given - a machine whose plan was read, then the owner's file gains an admin key
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const root = new Held();
        const dev = machineOf('dev', compose(project.files, [greeting, admin], root.port));
        const shown = await digestOf(dev);
        project.lay('Machinefile', 'greeting: hello\nadmin: git\n');

        // When - the apply is given the digest read before, then the digest of the plan read again
        const changed = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--seen',
            shown,
            '--yes',
        );
        const [ranBefore, askedBefore] = [[...dev.ran], [...root.asked]];
        const again = await digestOf(dev);
        const [exit, , refused] = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--seen',
            again,
            '--yes',
        );

        // Then - the first runs nothing and asks nothing, the plan read again has another digest, and it runs
        expect([changed, ranBefore, askedBefore]).toStrictEqual([
            [2, '', `machinefile.plan-changed: ${shown}`],
            [],
            [],
        ]);
        expect([again === shown, exit, refused, root.asked.length]).toStrictEqual([
            false,
            0,
            '',
            1,
        ]);
    });

    test('an admin step whose guard was killed stops the whole plan: nothing runs after it, the rights are given back, and no key it stopped is recorded', async () => {
        // Given - a plan whose admin key runs first and whose guard of its first step is killed, then a key of the user
        const project = await projectOf({ Machinefile: 'admin: loose\nwords: [hi]\n' });
        const root = new Held();
        root.unsupervised = 'apt-get install loose';
        const dev = machineOf('dev', compose(project.files, [admin, words], root.port));
        const shown = refusedOf(
            await dev.command('machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'),
        );

        // When - its plan is applied
        const told = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
            '--seen',
            shownDigest(shown),
        );
        const kept = await historyOf(record, background(), dev, applies);

        // Then - it fails as unsupervised, no step ran after it, the rights were given back, and nothing was recorded
        expect(told).toStrictEqual([
            1,
            '',
            'machinefile.root-unsupervised: dev: system.root-unsupervised: apt-get',
        ]);
        expect([root.ran, dev.ran, root.ended, kept]).toStrictEqual([
            ['apt-get install loose'],
            [],
            1,
            [],
        ]);
    });

    test('an admin step that ran past its bound in a guest stops the whole plan and tells the owner it may still run: nothing runs after it, the rights are given back, and no key it stopped is recorded', async () => {
        // Given - a plan whose admin key runs first and whose first step runs past its bound, then a key of the user
        const project = await projectOf({ Machinefile: 'admin: loose\nwords: [hi]\n' });
        const root = new Held();
        root.tooLong = 'apt-get install loose';
        const dev = machineOf('dev', compose(project.files, [admin, words], root.port));
        const shown = refusedOf(
            await dev.command('machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'),
        );

        // When - its plan is applied
        const told = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
            '--seen',
            shownDigest(shown),
        );
        const kept = await historyOf(record, background(), dev, applies);

        // Then - the owner is told the step may still run, nothing ran after it, the rights went back, nothing recorded
        expect(told).toStrictEqual([
            1,
            '',
            'machinefile.root-unsupervised: dev: system.too-long: apt-get',
        ]);
        expect([root.ran, dev.ran, root.ended, kept]).toStrictEqual([
            ['apt-get install loose'],
            [],
            1,
            [],
        ]);
    });

    test('an admin step whose guard was killed is said as unsupervised even when the record of the file cannot be read', async () => {
        // Given - the plan of the killed guard, and a record of what was applied that is no record
        const project = await projectOf({ Machinefile: 'admin: loose\nwords: [hi]\n' });
        const root = new Held();
        root.unsupervised = 'apt-get install loose';
        const dev = machineOf('dev', compose(project.files, [admin, words], root.port));
        const shown = refusedOf(
            await dev.command('machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'),
        );
        await dev.remember(background(), applies, '"garbage"');

        // When - the plan is applied
        const told = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
            '--seen',
            shownDigest(shown),
        );

        // Then - the guard is what it says, not the record, and nothing ran after it
        expect([told, root.ran, dev.ran, root.ended]).toStrictEqual([
            [1, '', 'machinefile.root-unsupervised: dev: system.root-unsupervised: apt-get'],
            ['apt-get install loose'],
            [],
            1,
        ]);
    });

    test('a carried key whose admin step had its guard killed stops the whole plan as unsupervised too', async () => {
        // Given - a key that carries its own steps, whose admin step's guard is killed, before a key of the user
        const project = await projectOf({ Machinefile: 'carried: [lift]\nwords: [hi]\n' });
        const root = new Held();
        root.unsupervised = 'apt-get install lift';
        const dev = machineOf(
            'dev',
            compose(project.files, [new Carrier().key(), words], root.port),
        );
        const shown = refusedOf(
            await dev.command('machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'),
        );

        // When - its plan is applied
        const told = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
            '--seen',
            shownDigest(shown),
        );

        // Then - it fails as unsupervised, and the key of the user never ran
        expect(told).toStrictEqual([
            1,
            '',
            'machinefile.root-unsupervised: dev: system.root-unsupervised: apt-get',
        ]);
        expect([dev.ran, root.ended]).toStrictEqual([[], 1]);
    });

    test('an admin step runs through the port of root alone, never on the machine, and a step of the user never through it', async () => {
        // Given - a plan of two admin steps and one step of the user
        const project = await projectOf({ Machinefile: 'greeting: hello\nadmin: git\n' });
        const root = new Held();
        const dev = machineOf('dev', compose(project.files, [greeting, admin], root.port));

        // When - it is applied
        const [exit] = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
            '--seen',
            await digestOf(dev),
        );

        // Then - each ran where it belongs
        expect([exit, root.ran, dev.ran]).toStrictEqual([
            0,
            ['apt-get install git', 'apt-mark hold git'],
            ['say hello'],
        ]);
    });
});
