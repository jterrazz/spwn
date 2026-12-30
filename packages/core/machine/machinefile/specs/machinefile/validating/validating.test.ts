import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { held, refused } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { invalid, keyRefused } from '../../../contract/modes.ts';
import { validation } from '../../../internal/application/validating.ts';

// value: a key of the proof whose document reads as any text, and whose owner refuses, as it plans, a plugin no
// source holds, as the key `plugins` refuses one.
const sourced = defineKey({
    name: 'sourced',
    wanted: wire.text(),
    plan: async (_context, _machine, wanted) => {
        await Promise.resolve();
        if (wanted !== 'held') {
            throw new Error(`no source of the Library holds it: ${wanted}`);
        }
        return [];
    },
});

// value: a source that moved, as the Library says it.
const moved = new Mode({
    code: 'proof.moved',
    repair: 'run `spwn-next sources update team` to read it',
    type: refused,
    when: 'the source moved',
});

// value: where a file of the proof is refused, and by what.
type Wrong = { readonly key?: string; readonly plan?: Error; readonly read?: Error };

describe('validating', () => {
    afterEach(settled);

    // invariant: a validation refused says what to do about its cause, and to write the keys right only when a key is
    // what is wrong.
    test.each([
        ['its plan finds a source that moved', { plan: moved.of('team') }, moved.repair],
        ['it cannot be read', { read: moved.of('team') }, moved.repair],
        ['its owner refuses its value', { plan: new Error('no such word') }, invalid.repair],
        ['nothing owns its key', { key: 'wrods' }, invalid.repair],
    ])('a file refused since %s says the repair of that', async (_why, wrong, repair) => {
        // Given - a file of one key, refused at one place
        const { key = 'words', plan, read }: Wrong = wrong;

        // When - it is validated
        const refusal = await validation(
            ['team.yaml'],
            { owned: ['words'], owner: (name) => (name === 'words' ? words : undefined) },
            {
                plan: async () => {
                    await Promise.resolve();
                    if (plan !== undefined) {
                        throw keyRefused.because(key, plan);
                    }
                },
                read: async () =>
                    await (read === undefined
                        ? Promise.resolve(new Map([[key, '["hello"]']]))
                        : Promise.reject(read)),
            },
        )
            .then(() => undefined)
            .catch((error: unknown) => held(error));

        // Then - the code is the same, and the repair is the one of what is wrong
        expect([refusal?.mode.code, refusal?.repair]).toStrictEqual([invalid.code, repair]);
    });

    // invariant: a file a validation passes is one a plan passes: a key its owner refuses as it plans is said by the
    // validation, which then refuses with `machinefile.invalid`; a file every owner plans is valid.
    test(
        'a validation refuses what its plan refuses, and passes what its plan passes',
        validatePlan,
    );
});

async function validatePlan(): Promise<void> {
    // Given - two files, only one of which names an unknown source
    const project = await projectOf({
        'bad.yaml': 'sourced: nope\nwords: [hello]\n',
        'good.yaml': 'sourced: held\n',
    });
    const dev = machineOf('dev', compose(project.files, [sourced, words], undefined));

    // When - validate both files and plan the unknown source
    const bad = await dev.command('machinefile', 'validate', '--on', 'dev', 'bad.yaml');
    const good = await dev.command('machinefile', 'validate', '--on', 'dev', 'good.yaml');
    const plan = await dev.command('machinefile', 'plan', '--on', 'dev', 'bad.yaml');

    // Then - both readers explain the missing source, the valid file passes and nothing runs
    expect([bad, good, plan[2]]).toStrictEqual([
        [2, '', 'machinefile.invalid: bad.yaml: sourced: no source of the Library holds it: nope'],
        [0, '{"valid":true,"files":[{"file":"good.yaml","refused":[]}]}\n', ''],
        'machinefile.key-refused: sourced: no source of the Library holds it: nope',
    ]);
    expect(dev.ran).toStrictEqual([]);
}
