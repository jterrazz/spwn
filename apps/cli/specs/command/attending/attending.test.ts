import { nameNeeded } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const switchOf = (name: string) => ({
    argument: false,
    help: '',
    many: false,
    name,
    on: false,
    optional: false,
    rest: false,
    short: '',
    switch: true,
});

// value: the words the engine is asked by a command whose call takes the switch, refused once for its name when it
// waits for one, with a person at the terminal or none.
async function asks(
    { here, waits = false }: { readonly here: boolean; readonly waits?: boolean },
    ...typed: readonly string[]
) {
    const { data, drawn: out, errors } = drawn(sayings(), pipe);
    const asked: (readonly string[])[] = [];
    let named = false;
    const run = new Run({
        data,
        drawn: out,
        engine: {
            ask: async (context, words) => {
                asked.push(words);
                if (waits && !named) {
                    named = asked.length > 1;
                    await Promise.reject(nameNeeded.of('the plugin'));
                }
                await Promise.resolve(context);
            },
        },
        inputs: () => [switchOf('attended')],
        named: () => ['example.open', true],
        needsTerminal: sayings()['needs-terminal'],
        questions: [],
        seat: new Person({ answer: 'x', here }),
    });
    const exit = await run.do(background(), typed);
    return { asked, err: errors.said, exit };
}

// invariant: what opens on the screen opens for a person who is there, never for a program that types the same words.
describe('attending', () => {
    test('a person at the terminal is said to be there, and still is once they answered the question', async () => {
        // Given - a call that asks nothing, then one that waits for its name
        const plain = await asks({ here: true }, 'show', 'x');
        const waiting = await asks({ here: true, waits: true }, 'show', 'x');

        // Then - the command line says so each time it asks
        expect(plain.asked).toStrictEqual([['show', 'x', '--attended']]);
        expect(new Set(waiting.asked.map((words) => words.join(' ')))).toStrictEqual(
            new Set(['show x --attended']),
        );
    });

    test.each([
        ['nobody is at a terminal', false, []],
        ['the answer is read by a program', true, ['--json']],
        ['the name is given ahead', true, ['--confirm', 'x']],
        ['the yes is given ahead', true, ['--yes']],
        ['only a plan is asked', true, ['--plan']],
    ])('nobody is said to be there when %s', async (_when, here, words) => {
        // Given - the words of that caller
        const { asked, exit } = await asks({ here }, 'show', 'x', ...words);

        // Then - the engine is asked without the switch
        expect(exit).toBe(0);
        expect(asked).toStrictEqual([['show', 'x', ...words.filter((word) => word !== '--json')]]);
    });

    test('words that say a person is there where nobody is are refused before the engine is asked', async () => {
        // Given - a script that types the switch
        const { asked, err, exit } = await asks({ here: false }, 'show', 'x', '--attended');

        // Then - refused, and nothing was asked
        expect([exit, asked]).toStrictEqual([2, []]);
        expect(err).toContain('needs a person');
    });
});
