import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { describe, expect, test } from 'vitest';
import { describe, test, expect } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const coming = new Mode({
    code: 'example.coming',
    repair: 'ask again',
    type: failed,
    when: 'the list is still downloading',
});

// value: a plan asked at a terminal, whose list is still coming the first times it is asked, by how far it is.
async function planned(
    here: boolean,
    ...far: readonly string[]
): Promise<{ asked: number; errors: string; exit: number; lines: string[]; out: string }> {
    const { data, drawn: output, errors, out } = drawn(sayings(), pipe);
    const left = [...far];
    const lines: string[] = [];
    let asked = 0;
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (_context, _words, each) => {
                asked += 1;
                await Promise.resolve();
                const now = left.shift();
                if (now !== undefined) {
                    throw coming.of(now);
                }
                each({ call: '', document: undefined, words: 'planned\n' });
            },
        },
        seat: new Person({ here }),
        waiting: {
            on: coming,
            says: (line) => {
                lines.push(line);
            },
        },
    });
    const exit = await run.do(background(), ['plugins', 'plan', 'jq']);
    return { asked, errors: errors.said, exit, lines, out: out.said };
}

describe('waiting', () => {
    test('a person at the terminal waits on one line that says how far it is, then reads the answer', async () => {
        // Given - a list that takes two asks to come, and a person
        const told = await planned(true, 'dev, 10 % so far', 'dev, 60 % so far');

        // Then - asked again by itself, the line taken away before the answer, and nothing refused
        expect(told).toStrictEqual({
            asked: 3,
            errors: '',
            exit: 0,
            lines: [
                'the list is still downloading: dev, 10 % so far',
                'the list is still downloading: dev, 60 % so far',
                '',
            ],
            out: 'planned\n',
        });
    });

    test('with nobody at the terminal the command ends with the refusal, asked once', async () => {
        // Given - a list still coming, and nobody
        const told = await planned(false, 'dev');

        // Then - it is refused as it was, and says no line
        expect(told).toStrictEqual({
            asked: 1,
            errors: 'the list is still downloading: dev\n  repair: ask again\n',
            exit: 1,
            lines: [],
            out: '',
        });
    });
});
