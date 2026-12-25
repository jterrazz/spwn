import { describe, expect, test } from 'vitest';

import { plainWords, questioned, worded } from '../worded.ts';

describe('worded', () => {
    test('a refusal keeps its reason and its first next step, without a code or a digest', () => {
        // Given - a refusal as the engine tells it, on dev
        const said = worded(
            {
                code: 'machine.unreachable',
                repair: 'start it with `spwn start <machine>`. Then look again',
                subject: 'hypervisor.cut: no route (a1b2c3d4e5f60718)',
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

    test.each([
        'curl: (6) Could not resolve host: github.com',
        'github.com: the connection timed out',
        'machine.local: no route',
        'memory.db: shape 7',
        'check that this Mac reaches github.com, then open Spwn again',
        'correct the named entry in configuration.yaml, then open Spwn again',
        'write it in the .config folder of /Users/me/a1b2c3d4e5f60718/work',
        'needs 120000000000 bytes',
    ])('%s is said whole', (said) => {
        // Given - words with a host, a file, a folder or a size in them
        // Then - none is taken for a code or a mark
        expect(plainWords(said)).toBe(said);
    });

    test.each([
        ['machine.unreachable', ''],
        ['dev: hypervisor.tart-unplaced: curl failed', 'dev: curl failed'],
        [`ghcr.io/acme/base@sha256:${'a1'.repeat(32)}: denied`, 'ghcr.io/acme/base: denied'],
        ['The plan is now a1b2c3d4e5f60718, not the one read. Nothing ran.', 'Nothing ran.'],
        ['\u001B[31mno\u001B[0m \u202Eroute\nleft', 'no route left'],
    ])('%j is said %j', (said, whole) => {
        // Given - a cause, a mark, or what only a terminal reads
        // Then - it goes by its exact shape, or with the whole sentence that holds it
        expect(plainWords(said)).toBe(whole);
    });

    test('a refusal whose own words cannot be said keeps the sentence of its kind', () => {
        // Given - a subject that is only about a mark
        const said = worded({
            code: 'machinefile.plan-changed',
            subject: 'read a1b2c3d4e5f60718, now b1b2c3d4e5f60718',
            when: 'the plan changed since it was read',
        });

        // Then - no hole where the marks were
        expect(said).toBe('The plan changed since it was read.');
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
