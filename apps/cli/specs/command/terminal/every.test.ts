import { realKernel } from '@spwn/core/engine/system';
import { nameNeeded, typedOf, wordNeeded } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { asksPerson } from '@spwn/core/kernel/confirmation/known';
import { declared } from '@spwn/engine/declared';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const kernel = realKernel(() => {
    throw new Error('the process was asked to end');
});

// value: every call of the program that waits for a name or a word after `--confirm`, always or by its input, and the
// refusal it waits by; a rebuild declares one and is closed, so it waits for none.
const waiting = declared(kernel)
    .map((one) => one.meta())
    .filter(
        ({ erases, name, names, word }) =>
            [erases, names, word].some((one) => one !== '') && name !== 'machines.rebuild',
    )
    .map(({ name, word }) => {
        const holds = 'dev, and what it holds';
        return word === ''
            ? { call: name, refusal: nameNeeded.of(holds), text: 'dev', what: 'name' }
            : { call: name, refusal: wordNeeded.of(holds), text: word, what: 'word' };
    });

describe('every', () => {
    test.each(waiting)('$call asks a person its $what once, and goes on', async (one) => {
        // Given - an engine that waits for the name of what the call changes, or for its word
        const { call, refusal, text, what } = one;
        const heard: (readonly [asking: boolean, typed: string])[] = [];
        const person = new Person({ answer: text, here: true });
        const { data, drawn: out } = drawn(sayings(), pipe);
        const run = new Run({
            awaiting: async () => await Promise.resolve(text),
            data,
            drawn: out,
            engine: {
                ask: async (context) => {
                    heard.push([asksPerson(context), typedOf(context)]);
                    await Promise.resolve();
                    if (typedOf(context) === '') {
                        throw refusal;
                    }
                },
            },
            named: () => [call, true],
            seat: person,
        });

        // When - its command is typed with no --confirm
        const exit = await run.do(background(), call.split('.'));

        // Then - one question names what goes, and what was typed is sent once
        expect([exit, heard]).toStrictEqual([
            0,
            [
                [false, ''],
                [true, ''],
                [false, text],
            ],
        ]);
        expect(person.asked).toStrictEqual([
            `dev, and what it holds, ${what}: Type ${text} to confirm, or nothing to leave it as it is.`,
        ]);
    });
});
