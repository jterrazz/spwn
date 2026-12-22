import { bindPlan } from '../call.ts';
import { someUndone, undoneIn } from '../undone.ts';
import { background } from '../../confirmation/context.ts';
import { held } from '../../failure/failure.ts';
import { wire } from '../../schema/schema.ts';
import type { Answer } from '../../command/command.ts';
import { Program } from '../../command/command.ts';
import { toldLine } from '../../command/wire.ts';

const turned = wire.document('Turned', { left: wire.list(wire.text()) });
const inputs = { left: { help: 'the machines it leaves', how: 'argument' } } as const;

const turn = bindPlan(
    {
        answers: turned,
        errors: [],
        example: 'specimen turn lab',
        inputs,
        mark: 'plans',
        name: 'specimen.turn',
        summary: 'Turn every machine.',
        undone: undoneIn(turned, 'the same turn again', (answer) => answer.left),
    },
    async (_context, input) =>
        await Promise.resolve({ left: input.left.split(' ').filter((name) => name !== 'none') }),
    async () => await Promise.resolve({ steps: ['turn each'], writes: [] }),
);

const program = new Program({ calls: [turn], name: 'demo' });

describe('undone', () => {
    test('machines not done are answered whole, then fail the command by one code that names them', async () => {
        // Given - a call for several machines that leaves lab and dev
        const heard: Answer[] = [];
        const each = (one: Answer): void => {
            heard.push(one);
        };

        // When - it is asked, asked with none left, and planned
        const failed = await program
            .answer(background(), ['specimen', 'turn', 'lab dev'], each)
            .then(() => undefined, held);
        const told = await Promise.all(
            [['lab dev'], ['none'], ['lab', '--plan']].map(
                async (words) =>
                    await program.told(background(), ['specimen', 'turn', ...words]),
            ),
        );

        // Then - the answer came first, with the failure thrown after it; none left, or a plan, fails nothing
        expect(heard.map((one) => [one.document, one.undone])).toStrictEqual([
            [{ left: ['lab', 'dev'] }, failed],
        ]);
        expect([failed?.mode.code, failed?.subject, failed?.repair]).toStrictEqual([
            'call.some-not-done',
            'lab, dev',
            `try the same turn again, or ${someUndone.repair}`,
        ]);
        expect(told).toStrictEqual([
            [1, '{"left":["lab","dev"]}\n', 'call.some-not-done: lab, dev'],
            [0, '{"left":[]}\n', ''],
            [0, '{"steps":["turn each"],"writes":[]}\n', ''],
        ]);
    });

    test('what crosses to another program is the answer alone', async () => {
        // Given - a call that leaves lab
        const asked = '{"left":"lab"}';

        // When - the engine invokes it
        const answer = await turn.invoke(background(), asked);

        // Then - the line holds the document and no failure, as before the call named what it left
        expect(toldLine({ answer, kind: 'answer' })).toBe('{"answer":{"left":["lab"]}}');
    });
});
