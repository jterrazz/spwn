import { operating } from '@spwn/core/kernel/command/operation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { Header, hour } from '../../../infrastructure/outbound/terminal/header.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const room = 'check room for lab: up to 50 GB beside the old one, 500 GB free';

// value: what a command of the images leaves on its two streams, its engine telling the whole operation again at each
// step it begins, as the engine does.
async function built(...args: readonly string[]): Promise<{ errors: string; out: string }> {
    const { data, drawn: output, errors, out } = drawn(sayings(), pipe);
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (context, words, each) => {
                const tell = operating(context);
                const steps = [{ name: room }, { name: 'replace lab' }];
                tell?.({ id: 'a', state: 'queued', steps: [] });
                tell?.({ id: 'a', state: 'running', steps: steps.slice(0, 1) });
                tell?.({ id: 'a', state: 'running', steps });
                tell?.({ id: 'a', state: 'done', steps });
                await Promise.resolve();
                each(
                    words.includes('--json')
                        ? { call: 'images.build', document: { made: true }, words: '' }
                        : { call: '', document: undefined, words: 'made\n' },
                );
            },
        },
        header: new Header({ err: errors, hour, reader: pipe, said: sayings() }),
        named: (words) => [words.slice(0, 2).join('.'), true],
        now: () => new Date(2026, 10, 30, 14, 2),
        told: ['images.build'],
    });
    await run.do(background(), [...args]);
    return { errors: errors.said, out: out.said };
}

describe('telling', () => {
    test('a build says each step once and the hour it begins at, beside its answer', async () => {
        // Given - a build typed for its words
        const said = await built('images', 'build', 'lab.yaml');

        // Then - the room and the swap are said on the stream of refusals, and the answer stays what it is
        expect(said).toStrictEqual({ errors: `14:02 ${room}\n14:02 replace lab\n`, out: 'made\n' });
    });

    test('a program that reads data and a call outside those told are said no step', async () => {
        // Given - the same build asked as data, and another call
        const data = await built('images', 'build', 'lab.yaml', '--json');
        const other = await built('images', 'list');

        // Then - neither writes a step
        expect([data.errors, other.errors]).toStrictEqual(['', '']);
    });
});
