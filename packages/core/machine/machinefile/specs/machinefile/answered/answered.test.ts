import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { greeter, machineOf, projectOf } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

// value: what a step of the proofs answers, by a machine that ends its one command so, refused unless an exit is given.
type Answer = { readonly errors?: string; readonly exit?: number; readonly output: string };

// value: an apply of `shout` on dev, whose command ends with the answer given.
async function applied(answer: Answer, ...more: readonly string[]) {
    const project = await projectOf({ Machinefile: 'greeting: shout\n' });
    const dev: Machine = machineOf('dev', compose(project.files, [greeter('say')], undefined));
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) =>
            args.at(-1) === 'shout' ? { exit: 1, ...answer } : await run(...args),
    });
    const plan = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
    const digest = /"digest":"(?<digest>[^"]+)"/u.exec(plan[1])?.groups?.digest ?? '';
    return await dev.command(
        'machinefile',
        'apply',
        '--on',
        'dev',
        'Machinefile',
        '--yes',
        '--seen',
        digest,
        ...more,
    );
}

const said = 'machinefile.step-failed: dev: greeting: say shout to dev (exit 1)';

// invariant: the refusal of a step is all a person reads, on the terminal, in a document and in the journal, so it
// holds the end of what the step answered.
describe('answered', () => {
    afterEach(settled);

    test.each<readonly [string, Answer, string]>([
        [
            'its errors before its output',
            { errors: 'E: no such package\n', output: 'Reading lists\n' },
            ': E: no such package',
        ],
        [
            'its output when its errors are empty',
            { errors: '', output: 'one\ntwo\n' },
            ': one; two',
        ],
        ['its exit alone when it answered nothing', { errors: '', output: '' }, ''],
        [
            'the last five lines',
            { output: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].join('\n') },
            ': c; d; e; f; g',
        ],
    ])(
        'a step that fails is told with %s, and the machine is named',
        async (_what, answer, end) => {
            // Given - a step refused with that answer

            // When - its plan is applied
            const failed = await applied(answer);

            // Then - the refusal names the machine, the step and what it answered
            expect(failed).toStrictEqual([1, '', `${said}${end}`]);
        },
    );

    test('a secret a step printed is withheld, and a long answer is cut at its start', async () => {
        // Given - a token no fixture may write whole, and an answer of ten thousand letters
        const token = ['ghp', 'a1B2'.repeat(9)].join('_');

        // When - each is answered by a step that fails
        const refused = await applied({ errors: `denied for ${token}`, output: '' });
        const cut = await applied({ errors: `${'n'.repeat(10_000)} end`, output: '' });

        const [secret, long] = [refused[2], cut[2]];

        // Then - the token is gone, and the end of the long one stays within its bound
        expect([secret.includes(token), secret.startsWith(`${said}: denied for `)]).toStrictEqual([
            false,
            true,
        ]);
        expect([long.length, long.endsWith('n end')]).toStrictEqual([said.length + 602, true]);
    });

    test('a token a step that did its work printed is withheld from the answer of the apply', async () => {
        // Given - an invented token, printed by a step that ends well
        const token = `tk-${'4f9Zq7'.repeat(6)}`;

        // When - its plan is applied
        const [exit, answer] = await applied({
            exit: 0,
            output: `sent Authorization: Bearer ${token}\n`,
        });

        // Then - the answer holds what the step printed, but the token
        expect(exit).toBe(0);
        expect(answer).toContain('"output":"sent Authorization: Bearer withheld"');
        expect(answer).not.toContain(token);
    });
});
