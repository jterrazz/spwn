import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { refusedOf, shownDigest } from '../../../__tests__/machinefile/proofs.ts';
import { following } from '../../../__tests__/machinefile/updating.ts';
import { applied, plan as planOf } from '../../../contract/documents.ts';

// value: what a change asked for its plan answers.
const foretold = wire.document('', {
    digest: wire.sometimes(wire.text()),
    steps: wire.list(wire.text()),
    writes: wire.list(wire.text()),
});

// invariant: the plan of an apply and of an update is the one each runs, with the digest it is given back with: asked for
// it, nothing runs on the machine and no right is asked.
describe('foretold', () => {
    afterEach(settled);

    test('an update asked for its plan says the steps and the digest it runs them under, and asks no right', async () => {
        // Given - a machine that follows a file holding the key
        const { dev, held } = await following('apps: all\n', undefined);
        const shown = refusedOf(await dev.command('machinefile', 'update', '--on', 'dev'));

        // When - the update is asked for its plan
        const [exit, plan] = await dev.command('machinefile', 'update', '--on', 'dev', '--plan');

        // Then - each step by its key, the one as root said so, under the digest the update shows
        expect([exit, JSON.parse(plan)]).toStrictEqual([
            0,
            {
                digest: shownDigest(shown),
                steps: [
                    'apps: move the tool',
                    'apps: move the package, as root',
                    `Run these steps alone with --seen ${shownDigest(shown)}`,
                ],
                writes: [],
            },
        ]);
        expect([dev.ran, held.asked, held.ran]).toStrictEqual([[], [], []]);
    });

    test.each([
        { act: 'apply', text: 'words: [hello, there]\n' },
        { act: 'update', text: 'apps: all\n' },
    ])('$act runs the very steps its plan said, in their order', async ({ act, text }) => {
        // Given - a machine that follows a file, and the digest its plan names
        const { dev, held } = await following(text, undefined);
        const asked = ['machinefile', act, '--on', 'dev'];
        const [, plan] = await dev.command(...asked, '--plan');
        const { digest = '', steps } = strict(plan, foretold);
        const before = dev.ran.length + held.ran.length;

        // When - the act runs with that digest
        const [exit, done] = await dev.command(...asked, '--seen', digest, '--yes');

        // Then - each step it says it ran is the one foretold, and only the act ran any
        const ran = strict(done, applied).steps.map((step) => `${step.key}: ${step.does}`);
        expect([exit, before]).toStrictEqual([0, 0]);
        expect(ran).toStrictEqual(steps.slice(0, -1).map((step) => step.replace(', as root', '')));
        expect(ran).toHaveLength(2);
        expect(dev.ran.length + held.ran.length).toBeGreaterThan(0);
    });

    test('an apply asked for its plan says the steps of the plan of its file, and a plan that changed is refused', async () => {
        // Given - a machine that follows a file holding a word
        const { dev } = await following('words: [hello]\n', undefined);
        const asked = ['machinefile', 'apply', '--on', 'dev', '--plan'];
        const [, read] = await dev.command('machinefile', 'plan', '--on', 'dev');
        const planned = strict(read, planOf);

        // When - the apply is asked for its plan, with no digest, its own, and another
        const [bare, seen, other] = [
            await dev.command(...asked),
            await dev.command(...asked, '--seen', planned.digest),
            await dev.command(...asked, '--seen', '0123456789abcdef'),
        ];

        // Then - the steps and the digest of `machinefile plan`, and nothing ran
        expect(strict(bare[1], foretold).steps).toStrictEqual([
            ...planned.steps.map((step) => `${step.key}: ${step.does}`),
            `Run these steps alone with --seen ${planned.digest}`,
        ]);
        expect(seen[1]).toBe(bare[1]);
        expect(refusedOf(other)).toContain('machinefile.plan-changed');
        expect(dev.ran).toStrictEqual([]);
    });
});
