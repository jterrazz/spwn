import { someUndone } from '@spwn/core/kernel/call/undone';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const document = {
    extension: 'awake',
    on: false,
    widely: {
        beyond: [],
        machines: [
            { changes: true, from: 'all', held: 'the lid', machine: 'lab', state: 'off' },
            { changes: true, from: 'all', machine: 'dev', state: 'off' },
        ],
    },
};

// value: an engine that answers a choice for every machine whole, then fails for the one it did not do.
const leaving: Engine = {
    ask: async (_context, _words, each) => {
        const undone = someUndone.of('lab');
        each({ call: 'extensions.off', document, undone, words: '' });
        await Promise.reject(undone);
    },
};

async function ran(...args: readonly string[]): Promise<readonly [number, string, string]> {
    const { data, drawn: out, errors, out: written } = drawn(sayings(), pipe);
    const exit = await new Run({ data, drawn: out, engine: leaving }).do(background(), args);
    return [exit, written.said, errors.said];
}

describe('undone', () => {
    test('a machine not done ends the command 1, with the whole answer and the error in one object', async () => {
        // Given - an engine that answers for lab and dev, lab still holding
        // When - the command is run as data, then as text
        const [exit, out, err] = await ran('extensions', 'off', 'awake', '--all', '--json');
        const text = await ran('extensions', 'off', 'awake', '--all');

        // Then - one object holds the data whole and the error beside it; the text says each machine once
        expect([exit, err, out.trim().split('\n').length]).toStrictEqual([1, '', 1]);
        expect(JSON.parse(out)).toStrictEqual({
            citation: null,
            data: document,
            error: {
                code: 'call.some-not-done',
                repair: someUndone.repair,
                subject: 'lab',
                type: 'failed',
                when: someUndone.when,
            },
            machine: null,
        });
        expect(text).toStrictEqual([
            1,
            'extension\tawake\nlab\tturned off\tstill holds: the lid\ndev\tturned off\t\nask again: `spwn-next extensions off awake --all`\n',
            '',
        ]);
    });
});
