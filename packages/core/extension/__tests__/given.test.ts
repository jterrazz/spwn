import { steppingOn } from '../../kernel/call/stepping.ts';
import { background } from '../../kernel/confirmation/context.ts';
import { hold } from '../../kernel/secret/value.ts';
import { writes } from '../../kernel/step/step.ts';
import { ranStep } from '../given.ts';
import type { Machine } from '../machine.ts';
import { machineOf } from './__setup__/machine.ts';

type Asked = { readonly input: string | undefined; readonly words: readonly string[] };

// value: a machine that writes down each command it is asked, with the input it is handed.
function listening(): { readonly asked: Asked[]; readonly machine: Machine } {
    const asked: Asked[] = [];
    const ran = { exit: 0, output: '' };
    const machine: Machine = {
        ...machineOf(),
        run: async (_context, ...words) => {
            asked.push({ input: undefined, words });
            return await Promise.resolve(ran);
        },
        runGiven: async (_context, input, ...words) => {
            asked.push({ input: new TextDecoder().decode(input.reveal()), words });
            return await Promise.resolve(ran);
        },
    };
    return { asked, machine };
}

describe('given', () => {
    test('a step runs with the input it holds, by its own words or by those handed, and one of none runs without', async () => {
        // Given - a step that holds an input, and one that holds none
        const { asked, machine } = listening();
        const plain = writes('Reads it', ['cat']);
        const fed = plain.given(hold('', new TextEncoder().encode('kept')));

        // When - each is run
        await ranStep(background(), machine, fed);
        await ranStep(background(), machine, fed, ['confine', 'cat']);
        await ranStep(background(), machine, plain);

        // Then - the input is handed beside the words, never among them
        expect(asked).toStrictEqual([
            { input: 'kept', words: ['cat'] },
            { input: 'kept', words: ['confine', 'cat'] },
            { input: undefined, words: ['cat'] },
        ]);
    });

    test.each([
        ['a guest', true, ['lent', 'run', 'back']],
        ['this Mac', false, ['run']],
    ])('the turn is lent while a step runs inside %s', async (_case, guest, told) => {
        // Given - an act whose steps run beside the others, and a machine
        const order: string[] = [];
        const context = steppingOn(background(), async (part) => {
            order.push('lent');
            const ran = await part();
            order.push('back');
            return ran;
        });
        const machine: Machine = {
            ...machineOf(),
            guest: () => guest,
            run: async () => {
                order.push('run');
                return await Promise.resolve({ exit: 0, output: '' });
            },
        };

        // When - a step runs on it
        await ranStep(context, machine, writes('Reads it', ['cat']));

        // Then - a guest's step alone runs inside the loan
        expect(order).toStrictEqual(told);
    });
});
