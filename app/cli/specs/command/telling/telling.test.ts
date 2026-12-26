import { operating } from '@spwn/core/kernel/command/operation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { Header, hour } from '../../../infrastructure/outbound/terminal/header.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const room = 'check room for lab: up to 50 GB beside the old one, 500 GB free';

const making = [{ name: room }, { name: 'replace lab' }];

// value: what a command of the images leaves on its two streams, its engine telling the whole operation again at each
// step it begins, as the engine does.
async function built(
    steps: readonly { readonly name: string; readonly shown?: unknown; readonly state?: string }[],
    ...args: readonly string[]
): Promise<{ errors: string; out: string }> {
    const { data, drawn: output, errors, out } = drawn(sayings(), pipe);
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (context, words, each) => {
                const tell = operating(context);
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
        told: ['accounts.sign-in', 'images.build'],
    });
    await run.do(background(), [...args]);
    return { errors: errors.said, out: out.said };
}

describe('telling', () => {
    test('a build says each step once and the hour it begins at, beside its answer', async () => {
        // Given - a build typed for its words
        const said = await built(making, 'images', 'build', 'lab.yaml');

        // Then - the room and the swap are said on the stream of refusals, and the answer stays what it is
        expect(said).toStrictEqual({ errors: `14:02 ${room}\n14:02 replace lab\n`, out: 'made\n' });
    });

    test('a sign-in says the page and the code its step shows, once, and nothing of it to a program', async () => {
        // Given - a sign-in whose step shows a code, told again at each line of its operation
        const shown = { address: 'https://github.com/login/device', code: '1A2B-3C4D' };
        const steps = [{ name: 'sign in at GitHub', shown, state: 'running' }];

        // When - it is typed for its words, for a page alone, then for its data
        const said = await built(steps, 'accounts', 'sign-in');
        const page = await built(
            [{ name: 'sign in at npm', shown: { address: shown.address }, state: 'running' }],
            'accounts',
            'sign-in',
        );
        const data = await built(steps, 'accounts', 'sign-in', '--json');

        // Then - the page stands under its step, with the code when there is one
        expect([said.errors, page.errors, data.errors]).toStrictEqual([
            '14:02 sign in at GitHub\nopen https://github.com/login/device and enter the code 1A2B-3C4D\n',
            '14:02 sign in at npm\nopen https://github.com/login/device\n',
            '',
        ]);
    });

    test('a program that reads data and a call outside those told are said no step', async () => {
        // Given - the same build asked as data, and another call
        const data = await built(making, 'images', 'build', 'lab.yaml', '--json');
        const other = await built(making, 'images', 'list');

        // Then - neither writes a step
        expect([data.errors, other.errors]).toStrictEqual(['', '']);
    });

    test('a call outside those told says what it waits for while it waits, and nothing once that is over', async () => {
        // Given - a make that waits for an apply, and one that waited before it was told of
        const name = 'wait for another act: Applying the Machinefile to tour';
        const waits = await built(
            [
                { name, state: 'running' },
                { name: 'make lab', state: 'running' },
            ],
            'machines',
            'create',
        );
        const waited = await built([{ name, state: 'done' }], 'machines', 'create');

        // Then - the first says the act it waits for alone, the second nothing
        expect([waits.errors, waited.errors]).toStrictEqual([`14:02 ${name}\n`, '']);
    });
});
