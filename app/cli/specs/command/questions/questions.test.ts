import { questions } from '@spwn/core';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Question } from '../../../application/gateway/terminal.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

// value: how many times the engine and the person were asked by a command refused in the way a question answers, typed
// with a flag at a terminal.
async function typed(question: Question, flag?: string) {
    const person = new Person({ answer: 'typed', here: true });
    const { data, drawn: out } = drawn(sayings(), pipe);
    let asked = 0;
    const run = new Run({
        data,
        drawn: out,
        engine: {
            ask: async () => {
                asked += 1;
                await Promise.reject(question.refused.of(''));
            },
        },
        inputs: () => [
            {
                argument: false,
                help: 'what is asked',
                many: false,
                name: question.input,
                on: false,
                optional: false,
                rest: false,
                short: '',
                switch: false,
            },
        ],
        named: () => [question.call, true],
        questions: [question],
        seat: person,
    });
    const exit = await run.do(background(), ['asking', ...(flag === undefined ? [] : [flag])]);
    return { asked, exit, person: person.asked.length };
}

const every = questions.map((question) => ({ call: question.call, question }));

// invariant: an agent in a pane sits at a terminal as a person does, and would wait for ever on a question.
describe('questions', () => {
    test.each(every)('$call asks a person, once', async ({ question }) => {
        // Given - the call refused in the way its question answers, whatever is typed
        const told = await typed(question);

        // Then - the person is asked once, and the call twice
        expect([told.asked, told.person]).toStrictEqual([2, 1]);
    });

    test.each(every)('$call asks nothing with --json nor for a --plan', async ({ question }) => {
        // Given - the same call, its answer read by a program, or only its plan asked
        const told = [await typed(question, '--json'), await typed(question, '--plan')];

        // Then - it is refused at once, and nobody is asked
        expect(told.map(({ asked, person }) => [asked, person])).toStrictEqual([
            [1, 0],
            [1, 0],
        ]);
        expect(told.map(({ exit }) => exit > 0)).toStrictEqual([true, true]);
    });
});
