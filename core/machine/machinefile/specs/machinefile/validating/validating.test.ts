import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { compose } from '../../../composition.ts';
import { machineOf, projectOf, words } from '../__setup__/proofs.ts';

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

describe('validating', () => {
    afterEach(settled);

    // invariant: a file a validation passes is one a plan passes: a key its owner refuses as it plans is said by the
    // validation, which then refuses with `machinefile.invalid` (E2E-FIX-A #10); a file every owner plans is valid.
    test('a validation refuses what its plan refuses, and passes what its plan passes', async () => {
        // Given - one file whose key its owner refuses as it plans, and one it plans
        const project = await projectOf({
            'bad.yaml': 'sourced: nope\nwords: [hello]\n',
            'good.yaml': 'sourced: held\n',
        });
        const dev = machineOf('dev', compose(project.files, [sourced, words], undefined));

        // When - each is validated, and the bad one planned
        const bad = await dev.command('machinefile', 'validate', '--on', 'dev', 'bad.yaml');
        const good = await dev.command('machinefile', 'validate', '--on', 'dev', 'good.yaml');
        const plan = await dev.command('machinefile', 'plan', '--on', 'dev', 'bad.yaml');

        // Then - the validation and the plan refuse the bad one under its key, the good one is valid, and nothing ran
        expect([bad, good, plan[2]]).toStrictEqual([
            [
                2,
                '',
                'machinefile.invalid: bad.yaml: sourced: no source of the Library holds it: nope',
            ],
            [0, '{"valid":true,"files":[{"file":"good.yaml","refused":[]}]}\n', ''],
            'machinefile.key-refused: sourced: no source of the Library holds it: nope',
        ]);
        expect(dev.ran).toStrictEqual([]);
    });
});
