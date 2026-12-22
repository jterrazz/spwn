import { typedOf } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { shownOf } from '@spwn/core/kernel/confirmation/known';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const doubtful = new Mode({
    code: 'demo.doubtful',
    repair: 'rename it first, to keep it',
    type: refused,
    when: 'nothing tells whose it is',
});

const command = ['machines', 'delete', 'dev', '--confirm', 'dev'];

// value: an engine that asks about dev by a mark until a name comes with it, and what each asking held.
function doubting(asked: string[][]): Engine {
    return {
        ask: async (context, words) => {
            asked.push([...words, typedOf(context), shownOf(context)]);
            await Promise.resolve();
            if (shownOf(context) === '') {
                throw doubtful.asking('dev: it may not be the one Spwn made', 'doubt:1');
            }
        },
    };
}

describe('question', () => {
    test.each([
        ['a person who types a name', { answer: 'dev', here: true }, 0, true],
        ['a person who types nothing', { answer: '', here: true }, 2, true],
        ['nobody at the terminal', { answer: 'dev', here: false }, 2, false],
    ] as const)('a refusal that carries a mark, with %s', async (_what, who, exit, asks) => {
        // Given - an engine that doubts dev
        const asked: string[][] = [];
        const person = new Person(who);
        const said = sayings();
        const { data, drawn: out, errors } = drawn(said, pipe);
        const run = new Run({ data, drawn: out, engine: doubting(asked), seat: person });

        // When - dev is deleted by its name
        const ended = await run.do(background(), command);

        // Then - only a name typed here goes back, with the mark, and the refusal writes no command for a script
        expect([ended, person.asked, asked.slice(1)]).toStrictEqual([
            exit,
            asks
                ? [
                      'dev: it may not be the one Spwn made, name: Type its name to go on, or nothing to leave it as it is.',
                  ]
                : [],
            exit === 0 ? [[...command, 'dev', 'doubt:1']] : [],
        ]);
        expect(errors.said.includes('--')).toBe(false);
    });
});
