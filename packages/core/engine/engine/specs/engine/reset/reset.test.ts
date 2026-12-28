import { example } from '@spwn/extensions/example';

import { defineCall } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { opened } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';

const context = background();

const said = wire.document('', { last: wire.text() });

const declaration = (verb: string) =>
    ({
        answers: said,
        errors: [],
        example: `outside ${verb} dev`,
        inputs: {},
        mark: 'acts',
        name: `outside.${verb}`,
        summary: `Say ${verb} for a machine.`,
    }) as const;

const callOf = (verb: string) =>
    defineCall({
        command: { on: onMachine, refuses: [] },
        declaration: declaration(verb),
        run: async (asked, machine) => {
            if (verb !== 'last') {
                await machine.remember(asked, 'word', JSON.stringify(verb));
            }
            const words = await machine.history(asked, 'word');
            return { last: words.at(-1) ?? '' };
        },
    });

// value: a part that sets something outside the memory of a machine and keeps its last word alone: `held` until it is
// taken back, then `free`.
function outside(): Extension {
    return {
        calls: ['held', 'free', 'broken', 'last'].map(callOf),
        histories: [
            {
                description: 'Whether something is still set outside, its last word alone.',
                keeps: 1,
                name: 'word',
                owes: (document) => {
                    if (document === '"broken"') {
                        throw new Error('no word this part wrote');
                    }
                    return document === '"held"' ? 'a door is still open' : undefined;
                },
            },
        ],
        name: 'outside',
        space: machineSpace,
        summary: 'A part of the proofs that sets something outside the memory.',
    };
}

// value: the engine over the specimen and that part, its memory opened, asked as the command line asks it.
async function engine(): Promise<
    (...words: readonly string[]) => Promise<readonly [number, string, string]>
> {
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                creation: async () => await Promise.resolve('dev@20261207T090000Z'),
                locate: async () => await Promise.resolve('dev'),
                names: async () => await Promise.resolve(['dev']),
                system: async () => await Promise.resolve('ubuntu'),
            }),
        },
        example(),
        outside(),
    );
    await opened(core);
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return async (...words) => {
        const [exit, answered, refused] = await program.told(context, words);
        return [exit, answered.trim(), refused] as const;
    };
}

const reset = ['memory', 'reset', '--confirm', 'reset'];

describe('reset', () => {
    test('a fresh start and one record asked together are refused, planned or not, and nothing is emptied', async () => {
        // Given - a machine a part set something on
        const run = await engine();
        await run('outside', 'held', '--on', 'dev');

        // When - both are asked, then planned
        const both = [...reset, '--fresh', '--record', 'outside.word/dev'];
        const told = [await run(...both), await run(...both, '--plan')];

        // Then - each is told to ask for one, and what the part set is still remembered
        const refused = [2, '', 'memory.two-resets: outside.word/dev'] as const;
        expect(told).toStrictEqual([refused, refused]);
        const last = await run('outside', 'last', '--on', 'dev');
        expect(last[1]).toContain('held');
    });

    test('a reset leaves what a part must still take back, and a switch that was off off', async () => {
        // Given - a machine a part set something on, and the specimen turned off there
        const run = await engine();
        await run('outside', 'held', '--on', 'dev');
        await run('extensions', 'off', 'example', '--machine', 'dev');

        // When - the memory is reset
        const [exit, emptied] = await run(...reset);

        // Then - the last word and the switch are as they were, and the reset does not say it took them
        expect([exit, emptied.includes('outside.word')]).toStrictEqual([0, false]);
        expect(emptied).toContain('example.greetings');
        const last = await run('outside', 'last', '--on', 'dev');
        const switched = await run('memory', 'dump', '--store', 'extensions.switches');
        expect(last[1]).toBe(String.raw`{"last":"\"held\""}`);
        expect(switched[1]).toContain(String.raw`\"on\":false`);
    });

    test('a fresh start names what is still set outside and where, takes nothing, and runs once it is taken back', async () => {
        // Given - the same machine
        const run = await engine();
        await run('outside', 'held', '--on', 'dev');

        // When - a fresh start is asked, then again once the part took it back
        const refused = await run(...reset, '--fresh');
        const kept = await run('outside', 'last', '--on', 'dev');
        await run('outside', 'free', '--on', 'dev');
        const done = await run(...reset, '--fresh');
        const after = await run('memory', 'dump');

        // Then - refused by the part, the machine and its words with the record there, then nothing is left
        expect(refused).toStrictEqual([
            2,
            '',
            'memory.unsettled: outside on dev: a door is still open',
        ]);
        expect(kept[1]).toContain('held');
        expect([done[0], after[1]]).toStrictEqual([0, '{"rows":[]}']);
    });

    test('a record that cannot be read is dropped alone, by the name its refusal says, and one that can is not', async () => {
        // Given - a machine whose part left a word it cannot read, and a machine's greeting beside it
        const run = await engine();
        const record = 'outside.word/dev@20261207T090000Z';
        await run('extensions', 'off', 'example', '--machine', 'dev');
        await run('outside', 'held', '--on', 'dev');
        const readable = await run(...reset, '--record', record);
        await run('outside', 'broken', '--on', 'dev');

        // When - a fresh start is refused, the record's drop is planned, then done
        const refused = await run(...reset, '--fresh');
        const planned = await run('memory', 'reset', '--record', record, '--plan');
        const dropped = await run(...reset, '--record', record);
        const left = await run('memory', 'dump');

        // Then - the refusal names the record, its plan says what it kept, and it alone is gone
        expect(readable[2]).toBe(
            `memory.readable: ${record}: outside on dev: a door is still open`,
        );
        expect(refused[2]).toBe(
            `memory.unsettled: outside on dev: what is left to take back could not be read (${record})`,
        );
        expect(planned[1]).toContain('Whether something is still set outside');
        expect(dropped).toStrictEqual([0, `{"emptied":["${record}"]}`, '']);
        expect([
            left[1].includes(`"store":"memory.aside","key":"${record}"`),
            left[1].includes('"store":"outside.word"'),
            left[1].includes('switches'),
        ]).toStrictEqual([true, false, true]);
    });

    test('a fresh start planned names every store it empties and what each kept, and is refused as it would be', async () => {
        // Given - a machine turned off for the specimen, on which a part holds something
        const run = await engine();
        await run('extensions', 'off', 'example', '--machine', 'dev');
        await run('outside', 'held', '--on', 'dev');

        // When - a fresh start is planned, then once the part took back what it held
        const refused = await run('memory', 'reset', '--fresh', '--plan');
        await run('outside', 'free', '--on', 'dev');
        const planned = await run('memory', 'reset', '--fresh', '--plan');
        const left = await run('memory', 'dump');

        // Then - refused before any word is asked, then every store that holds a row is named, and nothing is emptied
        expect(refused[2]).toBe('memory.unsettled: outside on dev: a door is still open');
        expect(planned[1]).toContain('extensions.switches (1): Whether one extension is on');
        expect(planned[1]).toContain('outside.word (1): Whether something is still set outside');
        expect(left[1]).toContain('outside.word');
    });
});
