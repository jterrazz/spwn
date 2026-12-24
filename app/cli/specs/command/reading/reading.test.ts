import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

type Asked = {
    readonly call?: string;
    readonly here?: boolean;
    readonly words?: readonly string[];
};

const coming = new Mode({
    code: 'example.coming',
    repair: 'ask again',
    type: failed,
    when: 'the list is still downloading',
});

const plan = ['machinefile', 'plan', '--on', 'dev'];

// value: a read that lasts five seconds, asked with or without a person, and every line said with it in its order.
async function read({ call = 'machinefile.plan', here = true, words = plan }: Asked = {}) {
    const { data, drawn: output, out } = drawn(sayings(), pipe);
    const said: string[] = [];
    let tick: ((seconds: number) => void) | undefined;
    let ended = 0;
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (_context, _words, each) => {
                await Promise.resolve();
                for (const second of [1, 2, 3, 4, 5]) {
                    tick?.(second);
                }
                each({ call: '', document: undefined, words: 'planned\n' });
                said.push(`answered: ${String(out.said !== '')}`);
            },
        },
        named: () => [call, true],
        on: (typed) => [true, typed.includes('--on')],
        seat: new Person({ here }),
        waiting: {
            ticking: (told) => {
                tick = told;
                return () => {
                    tick = undefined;
                    ended += 1;
                };
            },
            on: coming,
            says: (line) => {
                said.push(line);
            },
        },
    });
    const exit = await run.do(background(), words);
    return { ended, exit, said };
}

describe('reading', () => {
    test.each([
        ['plans', 'machinefile.plan'],
        ['lists what follows', 'machinefile.list'],
    ])(
        'a person who %s a machine reads for how long it has been read, and the line is gone before the answer',
        async (_what, call) => {
            // Given - a read of dev that takes five seconds
            const told = await read({ call });

            // Then - it says so from the fourth, takes the line away, then answers, and the clock is let go
            expect({ exit: told.exit, said: told.said }).toStrictEqual({
                exit: 0,
                said: ['Reading dev: 4 s so far', 'Reading dev: 5 s so far', '', 'answered: true'],
            });
            expect(told.ended).toBeGreaterThan(0);
        },
    );

    test.each([
        ['nobody at the terminal', { here: false }],
        ['a program that reads data', { words: [...plan, '--json'] }],
        ['another read', { call: 'machinefile.show' }],
        ['a plan of this Mac', { words: ['machinefile', 'plan'] }],
    ])('%s is told no line', async (_case, asked) => {
        // Given - the same five seconds
        const told = await read(asked);

        // Then - the answer alone
        expect([told.exit, told.said.filter((line) => !line.startsWith('answered'))]).toStrictEqual(
            [0, []],
        );
    });
});
