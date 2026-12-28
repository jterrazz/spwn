import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import { keeps, recording } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { Carrier } from '../../../__tests__/machinefile/carrier.ts';
import {
    eachWord,
    listOfWords,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { Held } from '../../../__tests__/machinefile/root.adapter.ts';
import { compose } from '../../../composition.ts';
import { applied, applies, diff, plan, record } from '../../../contract/documents.ts';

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

    test('a token a carried step printed is withheld from the answer of the apply', async () => {
        // Given - a key that carries its own step, on a machine whose command prints an invented token
        const token = `tk-${'4f9Zq7'.repeat(6)}`;
        const project = await projectOf({ Machinefile: 'carried: [hello]\n' });
        const dev = machineOf('dev', compose(project.files, [new Carrier().key()], undefined));
        const output = `Authorization: Bearer ${token}`;
        Object.defineProperty(dev, 'run', {
            value: async () => await Promise.resolve({ errors: '', exit: 0, output }),
        });

        // When - its plan is applied
        const [exit, answered] = await approved(dev);

        // Then - what it printed is there, but the token
        expect([exit, strict(answered, applied).steps[0]?.output]).toStrictEqual([
            0,
            'Authorization: Bearer withheld',
        ]);
    });

    // invariant: what a key's plan says with no step is shown in the plan by its key, and never digested: a plan that
    // says it names the very steps, and so the digest, of the same plan that says nothing.
    test('what a carried key says with no step is shown in the plan by its key, outside its digest', async () => {
        // Given - a key that carries its own steps, once saying nothing more, once with a notice
        const project = await projectOf({ Machinefile: 'carried: [hello]\n' });
        const quiet = new Carrier();
        const telling = new Carrier();
        telling.notices = ['his file wins'];
        const plain = machineOf('dev', compose(project.files, [quiet.key()], new Held().port));
        const told = machineOf('dev', compose(project.files, [telling.key()], new Held().port));

        // When - each plan is read
        const [, quietly] = await plain.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
        );
        const [, saying] = await told.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');

        // Then - the notice by its key, and one digest for both
        const [one, other] = [strict(quietly, plan), strict(saying, plan)];
        expect([one.notices, other.notices, other.digest === one.digest]).toStrictEqual([
            undefined,
            [{ key: 'carried', says: 'his file wins' }],
            true,
        ]);
    });

    // invariant: what a key's plan says with no step rides on its row of the diff, whatever the row's state, and never
    // makes a row changed: a key that plans nothing and says something is present, and says it.
    test('what a carried key says with no step rides on its row of the diff, and leaves it present', async () => {
        // Given - a key that plans no step and says one thing, and one that plans a step and says it too
        const idle = new Carrier();
        idle.notices = ['his file wins'];
        const busy = new Carrier();
        busy.notices = ['his file wins'];
        const [none, one] = [
            await projectOf({ Machinefile: 'carried: []\n' }),
            await projectOf({ Machinefile: 'carried: [hello]\n' }),
        ];
        const still = machineOf('dev', compose(none.files, [idle.key()], new Held().port));
        const moving = machineOf('dev', compose(one.files, [busy.key()], new Held().port));

        // When - each machine is compared with its file
        const [, quietly] = await still.command(
            'machinefile',
            'diff',
            '--on',
            'dev',
            'Machinefile',
        );
        const [, busily] = await moving.command(
            'machinefile',
            'diff',
            '--on',
            'dev',
            'Machinefile',
        );

        // Then - both rows carry the notice; the one that plans nothing stays present
        const rows = [strict(quietly, diff).rows, strict(busily, diff).rows].map((each) =>
            each.map((row) => [row.key, row.state, row.notices]),
        );
        expect(rows).toStrictEqual([
            [['carried', 'present', ['his file wins']]],
            [['carried', 'changed', ['his file wins']]],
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
                'machinefile.step-failed: dev: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read',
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
                'machinefile.step-failed: dev: carried: machinefile.root-refused: carried: install lift as root: it ran once already, as the plan named it',
            ),
        ]).toStrictEqual([1, true]);
        expect([root.ran, await recorded(dev)]).toStrictEqual([['apt-get install lift'], []]);
    });

    test('an admin step of the same words that is handed another input than the one shown never reaches root', async () => {
        // Given - a key whose step takes an input the plan never showed, the moment root is authorized
        const project = await projectOf({ Machinefile: 'carried: [lift]\n' });
        const key = new Carrier({ late: true });
        const root = new Held();
        root.authorized = () => {
            const input = hold('', new TextEncoder().encode('other'));
            key.plan[0] = key.plan[0]?.given(input) ?? writes('no step', []);
        };
        const dev = machineOf('dev', compose(project.files, [key.key()], root.port));

        // When - its plan is applied
        const [exit, , refused] = await approved(dev);

        // Then - it is refused and nothing ran as root
        expect([exit, root.ran]).toStrictEqual([1, []]);
        expect(refused).toContain('install lift as root: no admin step of the plan that was read');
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
                'machinefile.step-failed: dev: carried: machinefile.root-refused: carried: install sneak as root: no admin step of the plan that was read',
            ),
        ]).toStrictEqual([1, true]);
        expect(root.ran).toStrictEqual([]);
    });

    test('a carried key is handed every document of the file, and its record keeps the document it answered, read back by what it keeps', async () => {
        // Given - a key whose record keeps the letters of its words, beside a key of words
        const project = await projectOf({ Machinefile: 'words: [hi]\ncarried: [ab, b]\n' });
        const key = new Carrier({ spelled: true });
        const dev = machineOf('dev', compose(project.files, [words, key.key()], undefined));

        // When - the file is applied, then applied again asked to remove, once a word no longer spells a letter
        const [first] = await approved(dev);
        const kept = await recorded(dev);
        project.lay('Machinefile', 'words: [hi]\ncarried: [b]\n');
        const removal = refusedOf(await applying(dev, '--remove', '--confirm', 'dev'));

        // Then - the key saw every document of the file, its record keeps its letters, and the letter its words no longer spell is taken back
        expect([first, kept.at(-1)]).toStrictEqual([0, { carried: ['a', 'b'], words: ['hi'] }]);
        expect(key.beside[0]).toStrictEqual([
            ['words', '["hi"]'],
            ['carried', '["ab","b"]'],
        ]);
        expect([
            removal.includes('carried, taken back: take back a (say unsaid-a)'),
            removal.includes('take back b'),
        ]).toStrictEqual([true, false]);
    });

    test('a key that keeps its own record is handed that record with nothing to take back, and its record is written though it ran no step', async () => {
        // Given - a key whose record keeps the letters of its words, applied once
        const project = await projectOf({ Machinefile: 'carried: [ab]\n' });
        const key = new Carrier({ spelled: true });
        const dev = machineOf('dev', compose(project.files, [key.key()], undefined));
        await approved(dev);

        // When - the file lists no word, and is applied with nothing taken back
        project.lay('Machinefile', 'carried: []\n');
        const [exit] = await approved(dev);
        const kept = await recorded(dev);

        // Then - the key read the record it kept, and the record keeps what its plan answered, none, with no step run
        expect([exit, key.records.at(-1), kept.at(-1)]).toStrictEqual([
            0,
            [['carried', '["a","b"]']],
            {},
        ]);
    });

    test('a key that keeps its own record and that the file no longer holds is recorded with what its plan answered', async () => {
        // Given - a key whose record keeps the letters of its words, applied once beside a key of words
        const project = await projectOf({ Machinefile: 'words: [hi]\ncarried: [ab]\n' });
        const key = new Carrier({ spelled: true });
        const dev = machineOf('dev', compose(project.files, [words, key.key()], undefined));
        await approved(dev);

        // When - the file no longer holds the key, and is applied asked to remove
        project.lay('Machinefile', 'words: [hi]\n');
        const shown = refusedOf(await applying(dev, '--remove', '--confirm', 'dev'));
        const [exit] = await applying(
            dev,
            '--remove',
            '--confirm',
            'dev',
            '--seen',
            shownDigest(shown),
        );
        const kept = await recorded(dev);

        // Then - its letters are taken back, and its record keeps what its plan answered once the file left it
        expect([exit, kept.at(-1)]).toStrictEqual([0, { carried: ['kept'], words: ['hi'] }]);
    });

    test('a key that keeps its own record, that the file no longer holds and that takes nothing back, drops its record as its plan answered', async () => {
        // Given - a key keeping its words, taking nothing back, answering no record once unheld, applied once
        const project = await projectOf({ Machinefile: 'words: [hi]\ncarried: [ab]\n' });
        const quiet = keeps(
            defineKey({
                name: 'carried',
                wanted: listOfWords,
                items: () => [],
                prepare: async (_context, _machine, wanted) =>
                    await Promise.resolve(
                        recording(
                            { removes: [], steps: [] },
                            wanted === undefined ? '' : JSON.stringify(wanted),
                        ),
                    ),
            }),
            (raw) => eachWord(strict(raw, listOfWords)),
        );
        const dev = machineOf('dev', compose(project.files, [words, quiet], undefined));
        await approved(dev);
        const before = await recorded(dev);

        // When - the file no longer holds the key, and is applied asked to remove
        project.lay('Machinefile', 'words: [hi]\n');
        const shown = refusedOf(await applying(dev, '--remove', '--confirm', 'dev'));
        const [exit] = await applying(
            dev,
            '--remove',
            '--confirm',
            'dev',
            '--seen',
            shownDigest(shown),
        );
        const kept = await recorded(dev);

        // Then - the record held the key's words, and holds nothing of the key once its plan answered none
        expect([before.at(-1), exit, kept.at(-1)]).toStrictEqual([
            { carried: ['ab'], words: ['hi'] },
            0,
            { words: ['hi'] },
        ]);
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
