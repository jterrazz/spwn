import { example } from '@spwn/extensions/example';

import { defineCall } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { over } from '../../../composition.ts';
import { opened } from '../__setup__/opened.ts';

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
        calls: ['held', 'free', 'last'].map(callOf),
        histories: [
            {
                description: 'Whether something is still set outside, its last word alone.',
                keeps: 1,
                name: 'word',
                owes: (document) => (document === '"held"' ? 'a door is still open' : undefined),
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
});
