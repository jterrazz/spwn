import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { runOnMachine } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { ask } from './__setup__/ask.ts';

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

// value: a fleet whose running dev follows a shared file at 03:00, whose `extensions:` holds that line beside a poem.
async function following(line: string) {
    let now = new Date('2026-12-01T12:00');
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
            answers: (guest, command) =>
                command[0] === 'say'
                    ? { errors: '', exit: 0, output: '' }
                    : booted.answers?.(guest, command),
        },
        world: { clock: { now: () => now } },
    });
    await ask(on, 'machinefile', 'follow', '--on', 'dev', file, '--nightly', '03:00');
    await ask(on, 'engine', 'beat', 'dev');
    const night = async (day: string) => {
        now = new Date(`${day}T03:00`);
        const before = on.asked.length;
        const [exit] = await on.run('engine', 'beat', 'dev');
        const said = on.asked.slice(before).filter((words) => words.includes('say')).length;
        const needs = await ask(on, 'needs', 'list');
        return {
            exit,
            lastNight: needs.includes('Last night'),
            lines: needs.split('under `extensions:`').length - 1,
            said,
        };
    };
    return { night, on };
}

afterEach(settled);

describe('strange', () => {
    afterEach(released);

    test.each([
        ['a misspelt name', "poen: 'off'", 'the nearest it has is `poem`'],
        ['the wrong case', "Poem: 'off'", 'the nearest it has is `poem`'],
        ['a name of a newer build', "telescope: 'off'", 'which a newer Spwn may know'],
        ['a word that is no switch', 'poem: maybe', 'engine.bad-switches: poem: maybe'],
    ])(
        '%s under `extensions:` stops a person who applies, and never the night, which applies the rest and leaves one need',
        async (_said, line, told) => {
            // Given - dev follows a shared file at 03:00 that holds that line beside a poem
            const { night, on } = await following(line);

            // When - two nights pass, then a person applies the same file
            const nights = [await night('2026-12-02'), await night('2026-12-03')];
            const byHand = await on.run('machinefile', 'apply', '--on', 'dev', file, '--yes');

            // Then - each night said the poem and left the need of the line alone, and the person is refused
            const quiet = { exit: 0, lastNight: false, lines: 1, said: 1 };
            expect(nights).toStrictEqual([quiet, quiet]);
            expect(byHand[0]).toBe(2);
            expect(byHand[2]).toContain(told);
        },
    );
});
