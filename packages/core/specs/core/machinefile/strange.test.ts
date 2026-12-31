import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { runOnMachine } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { ask } from '../__setup__/ask.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const file = '@studio/dev';
const booted = debian([]);

// value: an extension with one key, whose step says the poem on the machine each time it is applied.
const poem: Extension = {
    grants: [runOnMachine],
    keys: [
        defineKey({
            name: 'poem',
            plan: async (_context, _machine, wanted) =>
                await Promise.resolve([writes(`say ${wanted}`, ['say', wanted])]),
            wanted: wire.text(),
        }),
    ],
    name: 'poem',
    summary: 'Says a poem.',
};

// value: a fleet whose running dev follows a shared file, whose `extensions:` holds that line beside a poem.
async function following(line: string) {
    const raw = new TextEncoder().encode(
        `kind: machinefile\nextensions:\n    ${line}\npoem: hello\n`,
    );
    const on = await fleet([{ name: 'dev', running: true }], {
        besides: () => ({
            library: async () => await Promise.resolve([raw, true, 'a'.repeat(40)] as const),
        }),
        extensions: [poem],
        guests: {
            ...booted,
            answers: (guest, command, input) =>
                command[0] === 'say'
                    ? { errors: '', exit: 0, output: '' }
                    : booted.answers?.(guest, command, input),
        },
    });
    await ask(on, 'machinefile', 'follow', '--on', 'dev', file);
    return on;
}

afterEach(settled);

describe('strange', () => {
    afterEach(released);

    test.each([
        ['a misspelt name', "poen: 'off'", 'the nearest it has is `poem`'],
        ['the wrong case', "Poem: 'off'", 'the nearest it has is `poem`'],
        ['a name of a newer build', "telescope: 'off'", 'which a newer Spwn may know'],
        ['a word that is no switch', 'poem: maybe', 'engine.bad-switches: poem: maybe'],
        ['a list', '- poem', 'the key holds no document of names'],
    ])(
        '%s under `extensions:` stops a person who applies, with nothing run, and leaves one need',
        async (_said, line, told) => {
            // Given - dev follows a shared file that holds that line beside a poem
            const on = await following(line);

            // When - the needs are read, then a person applies the file
            const needs = await ask(on, 'needs', 'list');
            const byHand = await on.run('machinefile', 'apply', '--on', 'dev', file, '--yes');

            // Then - the line is one need, and the person is refused before the poem is said
            expect(needs.split('under `extensions:`')).toHaveLength(2);
            expect(byHand[0]).toBe(2);
            expect(byHand[2]).toContain(told);
            expect(on.asked.some((words) => words.includes('say'))).toBe(false);
        },
    );

    test.each([
        ['a misspelt name', "poen: 'off'", '`poen`, the nearest it has is `poem`'],
        ['a word that is no switch', 'poem: maybe', 'engine.bad-switches: poem: maybe'],
        ['a list', '- poem', 'engine.bad-switches: extensions'],
    ])(
        'a listing by day says the line it cannot read, and the row of every key it can: %s',
        async (_said, line, told) => {
            // Given - dev follows a file that holds that line beside a poem
            const on = await following(line);

            // When - its files are listed
            const listed = await ask(on, 'machinefile', 'list', '--on', 'dev');

            // Then - the line is said, and the poem has its row
            expect(listed).toContain(told);
            expect(listed).toContain('"matches":false');
            expect(listed).toContain('"item":"poem"');
        },
    );

    test('the key of an extension the same file turns off is not applied, and its plan says so', async () => {
        // Given - dev follows a file that turns the poem off and gives it a text
        const on = await following("poem: 'off'");

        // When - the file is planned, listed, and applied by hand
        const planned = await ask(on, 'machinefile', 'plan', '--on', 'dev', file);
        const listed = await ask(on, 'machinefile', 'list', '--on', 'dev');
        const byHand = await on.run('machinefile', 'apply', '--on', 'dev', file, '--yes');

        // Then - the plan has no step and one line that says why, and the poem was never said
        expect(planned).toContain('"steps":[]');
        expect(
            planned.split('kept, not applied while poem is off under `extensions:`'),
        ).toHaveLength(2);
        expect(listed).not.toContain('"item":"poem"');
        expect([byHand[0], on.asked.some((words) => words.includes('say'))]).toStrictEqual([
            2,
            false,
        ]);
    });
});
