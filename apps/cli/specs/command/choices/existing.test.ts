import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { afterEach, describe, expect, test } from 'vitest';

import { closed } from '../../../application/gateway/engine.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import type { Uses } from '../../../application/gateway/uses.ts';
import { person, pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { choosing } from '../__setup__/choosing.ts';
import { cleared } from '../__setup__/files.ts';
import { refusing } from '../__setup__/run.ts';

afterEach(cleared);

type Choice = Parameters<Uses['write']>[2];

const unlisted = new Mode({
    code: 'example.unlisted',
    repair: 'none',
    type: failed,
    when: 'the machines were not listed',
});

// value: the choices of one terminal, held in memory, and the new names of the machines renamed.
function held(choice?: Choice, renamed: ReadonlyMap<string, string> = new Map()) {
    const kept = { choice };
    const uses: Uses = {
        among: async () => await Promise.resolve([]),
        chosen: async () => await Promise.resolve(true),
        forget: async () => {
            await Promise.resolve();
        },
        read: async () => await Promise.resolve(kept.choice),
        renamed: async (_context, machine) => await Promise.resolve(renamed.get(machine)),
        write: async (_context, _terminal, next) => {
            kept.choice = next;
            await Promise.resolve();
        },
    };
    return { kept, uses };
}

// value: an engine whose machines are This Mac, titled `studio`, and `Build`, of the id `m1`.
const listing: Engine = {
    ask: async (_context, _words, each) => {
        const machines = [
            { id: 'This Mac', name: 'This Mac', state: 'running', title: 'studio' },
            { id: 'm1', name: 'Build', state: 'stopped' },
        ];
        each({ call: 'machines.list', document: { machines }, words: '' });
        await Promise.resolve();
    },
};

async function using(engine: Engine, uses: Uses, word: string, reader = pipe) {
    const { errors, out, run } = await choosing(engine, uses, 't1', reader);
    const exit = await run.do(background(), ['use', word]);
    return { exit, said: `${out.said}${errors.said}` };
}

// invariant: a terminal keeps a machine that exists, by any word `--on` finds it by.
describe('existing', () => {
    test('a machine that does not exist is refused with those that do, and the choice stays', async () => {
        // Given - a terminal that uses `Build`
        const { kept, uses } = held({ machine: 'Build' });

        // When - it asks for a machine nothing is named by
        const { exit, said } = await using(listing, uses, 'biuld');

        // Then - it is refused with the names there are, and uses the one it used
        expect(exit).not.toBe(0);
        expect(said).toContain(
            'this host has no machine of that name: biuld; there is This Mac, Build',
        );
        expect(kept.choice).toStrictEqual({ machine: 'Build' });
    });

    test.each(['Build', 'build', 'm1', 'studio'])(
        '%s names a machine that exists',
        async (word) => {
            // Given - a terminal that chose nothing
            const { kept, uses } = held();

            // When - it chooses the machine by that word
            const { exit, said } = await using(listing, uses, word);

            // Then - the word is kept as it was typed, and nothing says it was unchecked
            expect([exit, kept.choice?.machine]).toStrictEqual([0, word]);
            expect(said).not.toContain('without checking');
        },
    );

    test.each([
        { engine: refusing(closed), of: 'Spwn closed' },
        { engine: refusing(unlisted.of('')), of: 'machines that could not be listed' },
    ])('with $of, the machine is kept and said to be unchecked', async ({ engine }) => {
        // Given - a terminal that chose nothing
        const { kept, uses } = held();

        // When - it chooses a machine, read by a pipe then by a person
        const piped = await using(engine, uses, 'build');
        const drawn = await using(engine, uses, 'build', person);

        // Then - it is kept, and both read that it was not checked
        const unchecked = 'Spwn did not answer, so build is kept without checking that it exists';
        expect([piped.exit, drawn.exit, kept.choice?.machine]).toStrictEqual([0, 0, 'build']);
        expect(piped.said).toContain(`${unchecked}\n`);
        expect(drawn.said).toContain(unchecked);
    });

    test('the machine used before comes back by its new name', async () => {
        // Given - a terminal that used `old`, since renamed `Build`
        const { kept, uses } = held(
            { before: 'old', machine: 'studio' },
            new Map([['old', 'Build']]),
        );

        // When - it comes back to it
        const { exit } = await using(listing, uses, '-');

        // Then - it uses it by the name it has now
        expect([exit, kept.choice?.machine]).toStrictEqual([0, 'Build']);
    });
});
