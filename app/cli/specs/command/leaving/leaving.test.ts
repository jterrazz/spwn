import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Answer } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const cancelled = new Mode({
    code: 'example.cancelled',
    repair: 'copy it again',
    type: refused,
    when: 'the copy was cancelled, and what was there is untouched',
});

// value: what a person reads and the status they get, when they cancel as the engine answers what is given.
async function left(told: (each: (answer: Answer) => void) => void) {
    const { data, drawn: output, errors, out } = drawn(sayings(), pipe);
    const [context, cancel] = withCancel(background());
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (_context, _words, each) => {
                await Promise.resolve();
                cancel();
                told(each);
            },
        },
        named: () => ['machines.cp', true],
    });
    const exit = await run.do(context, ['machines', 'cp', 'a', 'dev:']);
    return { err: errors.said, exit, out: out.said };
}

describe('leaving', () => {
    test('a person who cancels is told in one line how it ended, and never an empty answer', async () => {
        // Given - a copy the engine stopped, one it never answered, and one that was already done
        const stopped = await left(() => {
            throw cancelled.of('dev:~/a');
        });
        const silent = await left((each) => {
            each({ call: 'machines.cp', document: undefined, words: '' });
        });
        const done = await left((each) => {
            each({ call: '', document: undefined, words: 'copied\n' });
        });

        // Then - each exits as interrupted: the first says it was cancelled, the second nothing, the last that it is done
        expect(stopped.err).toContain('was cancelled, and what was there is untouched: dev:~/a');
        expect(silent).toStrictEqual({ err: '', exit: 130, out: '' });
        expect([stopped.exit, stopped.out, done.exit, done.out]).toStrictEqual([
            130,
            '',
            130,
            'copied\n',
        ]);
    });
});
