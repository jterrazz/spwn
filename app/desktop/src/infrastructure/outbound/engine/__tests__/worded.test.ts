import { describe, expect, test } from 'vitest';

import { plainWords, questioned, worded } from '../worded.ts';

describe('worded', () => {
    test('a refusal keeps its reason and its first next step, without a code or a digest', () => {
        // Given - a refusal as the engine tells it, on dev
        const said = worded(
            {
                code: 'machine.unreachable',
                repair: 'start it with `spwn start <machine>`. Then look again',
                subject: 'ssh.refused: no route a1b2c3d4e5f60718',
                when: 'the machine did not answer',
            },
            ['dev'],
        );

        // Then - two sentences, its command whole
        expect(said).toBe('The machine did not answer: no route. Start it with `spwn start dev`.');
    });

    test('what the act names already is not said twice, and the cause it holds is what is said', () => {
        // Given - a failure that only holds another
        const said = worded(
            {
                code: 'a.b',
                holds: { code: 'c.d', subject: 'dev', when: 'nothing is left to stop' },
                when: 'the act failed',
            },
            ['dev'],
        );

        // Then - the held one alone, its machine left out
        expect(said).toBe('Nothing is left to stop.');
    });

    test('a file and a command keep their names, and a question loses the line of the terminal', () => {
        // Given - what the engine writes with a file, a command and its own flags
        // Then - neither is taken for a code
        expect(plainWords('config.json: not read; run `spwn show a1b2c3d4e5f60718`')).toBe(
            'config.json: not read; run `spwn show a1b2c3d4e5f60718`',
        );
        expect(
            questioned('This stops 2 servers. Confirm with --seen a1b2c3d4e5f60718 --yes.'),
        ).toBe('This stops 2 servers.');
    });
});
