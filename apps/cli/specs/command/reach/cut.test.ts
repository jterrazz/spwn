import { bind } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { exec, ssh } from '@spwn/core/machine/machine/contract/machines';
import { unpinned } from '@spwn/core/machine/machine/contract/modes';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const answer = async () => await Promise.resolve({ address: '', config: '', machine: '' });
const pinned = { hostKey: 'ssh-ed25519 AAAA' };

// value: a command line whose engine lets the first call past, then answers as told; its exit, what it said and what
// its engine was asked. A hostKey is what a machine alone is answered.
async function ran(
    words: readonly string[],
    given: {
        readonly exits: number;
        readonly key?: typeof pinned;
        readonly next?: FailureError | typeof closed;
    },
): Promise<{ asked: string[][]; err: string; exit: number; sessions: number }> {
    const said = sayings();
    const { data, drawn: out, errors } = drawn(said, pipe);
    const person = new Person({ exits: given.exits, here: true });
    const asked: string[][] = [];
    const run = new Run({
        data,
        drawn: out,
        engine: {
            ask: async (_context, typed, each) => {
                asked.push([...typed]);
                if (asked.length > 1 && given.next !== undefined) {
                    throw given.next;
                }
                const document = { address: '', config: '', machine: 'lab', ...given.key };
                each({ call: `machines.${typed[1] ?? ''}`, document, words: '' });
                await Promise.resolve();
            },
        },
        login: () => ['test-login'],
        name: 'spwn-next',
        named: () => ['', false],
        needsTerminal: said['needs-terminal'],
        notOpen: said['not-open'],
        reaches: [bind(ssh, answer).meta(), bind(exec, answer).meta()],
        seat: person,
    });
    const exit = await run.do(background(), words);
    return { asked, err: errors.said, exit, sessions: person.ran.length };
}

// invariant: a session of a machine that was cut says why, once, after its ssh said that the connection broke, and
// exits as ssh did; one that ended otherwise, and any a person opens, asks nothing more and says nothing more.
describe('cut', () => {
    test.each([
        ['what it needs was withdrawn', ['machines', 'ssh', 'lab'], unpinned.of('lab'), 'lab'],
        [
            'what it needs was withdrawn from a command',
            ['machines', 'exec', 'lab', '--', 'sleep', '9'],
            unpinned.of('lab'),
            'lab',
        ],
        ['its engine is closed', ['machines', 'ssh', 'lab'], closed, 'Spwn Next is not open'],
    ])(
        'a session of a machine cut since %s says so and exits 255',
        async (_, words, next, says) => {
            // Given - a machine whose ssh ends as one whose connection broke, and is refused when it asks again
            const { asked, err, exit, sessions } = await ran(words, {
                exits: 255,
                key: pinned,
                next,
            });

            // Then - it asked the same words again, ran one session, and said the reason
            expect(asked).toStrictEqual([words, words]);
            expect([exit, sessions]).toStrictEqual([255, 1]);
            expect(err).toContain(says);
        },
    );

    test.each([
        ['a machine whose command itself exits 255', { exits: 255, key: pinned }, 2],
        ['a machine whose command exits 1', { exits: 1, key: pinned, next: closed }, 1],
        ['a person whose connection broke', { exits: 255, next: closed }, 1],
    ])('%s runs one session and reads nothing more', async (_, given, times) => {
        // Given - a session that ends so
        const { asked, err, exit, sessions } = await ran(['machines', 'ssh', 'lab'], given);

        // Then - it exits as it did, with no word of ours
        expect([asked.length, err, exit, sessions]).toStrictEqual([times, '', given.exits, 1]);
    });
});
