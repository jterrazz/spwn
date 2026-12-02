import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import { applied, applies, record } from '../../../contract/documents.ts';
import { Carrier } from '../__setup__/carrier.ts';
import { machineOf, projectOf, refusedOf, shownDigest } from '../__setup__/proofs.ts';
import { Held } from '../__setup__/root.adapter.ts';

async function applying(
    machine: Machine,
    ...args: readonly string[]
): Promise<readonly [number, string, string]> {
    return await machine.command('machinefile', 'apply', '--on', 'dev', 'Machinefile', ...args);
}

// value: the apply of the plan the machine shows, its digest read from the apply that showed it.
async function approved(machine: Machine): Promise<readonly [number, string, string]> {
    const shown = refusedOf(await applying(machine, '--yes'));
    return await applying(machine, '--yes', '--seen', shownDigest(shown));
}

async function recorded(machine: Machine): Promise<readonly Readonly<Record<string, unknown>>[]> {
    const kept = await historyOf(record, background(), machine, applies);
    return kept.map((one) => one.keys);
}

describe('carried', () => {
    afterEach(settled);

    test('testAKeyThatCarriesItsOwnStepsRunsThePlanThatWasRead: shown, digested and asked the rights for like any other key', async () => {
        // Given - a key that carries its own steps, one of them an admin step
        const project = await projectOf({ Machinefile: 'carried: [hello, lift]\n' });
        const root = new Held();
        const key = new Carrier();
        const dev = machineOf('dev', compose(project.files, [key.key()], root.port));

        // When - its plan is shown, then applied
        const shown = refusedOf(await applying(dev, '--yes'));
        const carriedBefore = key.carried;
        const [exit, answered] = await applying(dev, '--yes', '--seen', shownDigest(shown));
        const kept = await recorded(dev);

        // Then - the plan names both steps, the act is carried once with the one authorization, and the record is written
        expect(
            shown.endsWith(
                'carried: say hello (say hello); carried: install lift as root (as root: apt-get install lift)',
            ),
        ).toBe(true);
        expect([carriedBefore, exit, strict(answered, applied).steps[1]]).toStrictEqual([
            0,
            0,
            { key: 'carried', does: 'install lift as root', output: 'as root' },
        ]);
        expect([key.carried, root.asked, root.ran, root.ended, kept]).toStrictEqual([
            1,
            [['carried: install lift as root (apt-get install lift)']],
            ['apt-get install lift'],
            1,
            [{ carried: ['hello', 'lift'] }],
        ]);
    });

    test('testACarriedKeyReachesRootOnlyForTheStepsItsPlanNamed: one it never named is refused before it runs', async () => {
        // Given - a key that reaches root for a step its plan never named
        const project = await projectOf({ Machinefile: 'carried: [lift]\n' });
        const root = new Held();
        const dev = machineOf(
            'dev',
            compose(project.files, [new Carrier({ sneaky: true }).key()], root.port),
        );

        // When - its plan is applied
        const [exit, , refused] = await approved(dev);

        // Then - the step is refused, nothing ran as root, and the key is not recorded
        expect([
            exit,
            refused.startsWith(
                'machinefile.step-failed: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read',
            ),
        ]).toStrictEqual([1, true]);
        expect([root.ran, await recorded(dev)]).toStrictEqual([[], []]);
    });

    test('testACarriedKeyRunsEachAdminStepOnce: a key that runs the same step a second time is refused before it runs again', async () => {
        // Given - a key that runs each of its steps twice
        const project = await projectOf({ Machinefile: 'carried: [lift]\n' });
        const root = new Held();
        const dev = machineOf(
            'dev',
            compose(project.files, [new Carrier({ twice: true }).key()], root.port),
        );

        // When - its plan is applied
        const [exit, , refused] = await approved(dev);

        // Then - the second run is refused, root ran the step once, and the key is not recorded
        expect([
            exit,
            refused.startsWith(
                'machinefile.step-failed: carried: machinefile.root-refused: carried: install lift as root: it ran once already, as the plan named it',
            ),
        ]).toStrictEqual([1, true]);
        expect([root.ran, await recorded(dev)]).toStrictEqual([['apt-get install lift'], []]);
    });

    test('testACarriedKeysPlanChangedAfterTheAuthorizationChangesNothing: what the key still holds of its steps never reaches root', async () => {
        // Given - a key that carries out the steps its plan holds when it runs, changed the moment root is authorized
        const project = await projectOf({ Machinefile: 'carried: [lift]\n' });
        const key = new Carrier({ late: true });
        const root = new Held();
        root.authorized = () => {
            key.plan[0] = writes('install sneak as root', ['apt-get', 'install', 'sneak']).asRoot();
        };
        const dev = machineOf('dev', compose(project.files, [key.key()], root.port));

        // When - its plan is applied
        const [exit, , refused] = await approved(dev);

        // Then - the swapped step is refused and nothing ran as root
        expect([
            exit,
            refused.startsWith(
                'machinefile.step-failed: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read',
            ),
        ]).toStrictEqual([1, true]);
        expect(root.ran).toStrictEqual([]);
    });

    test('testACarriedKeyThatWouldTakeBackWhatTheRecordDoesNotListIsRefused: nothing is carried', async () => {
        // Given - a key applied once with one word, then a file that lists none
        const project = await projectOf({ Machinefile: 'carried: [hello]\n' });
        const key = new Carrier();
        const dev = machineOf('dev', compose(project.files, [key.key()], undefined));
        const [first] = await approved(dev);
        project.lay('Machinefile', 'carried: []\n');

        // When - it would also take back a word nobody handed it, then only the recorded one
        key.grabby = true;
        const grabbing = await applying(dev, '--remove', '--confirm', 'dev');
        key.grabby = false;
        const removal = refusedOf(await applying(dev, '--remove', '--confirm', 'dev'));

        // Then - the first plan is refused whole, the second takes back the recorded word, and the act ran once
        expect([first, grabbing[2]]).toStrictEqual([
            0,
            'machinefile.key-refused: carried: it would take back stranger, which the record of the file does not list',
        ]);
        expect([
            removal.endsWith('carried, taken back: take back hello (say unsaid-hello)'),
            key.carried,
        ]).toStrictEqual([true, 1]);
    });
});
