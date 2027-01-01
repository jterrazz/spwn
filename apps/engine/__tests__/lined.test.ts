import type { Handler } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import { background, recordedTarget, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { excused, lined } from '../lined.ts';
import { dev } from './support/doored.ts';
import { kept } from './support/ground.ts';
import { change, naming, read, settled } from './support/specimens.ts';

const answers = async (): Promise<unknown> => await Promise.resolve({});

// value: the lines the journal kept of calls asked in turn, each by its name and the machine it is about; a gate that
// lets everything past stands before those a machine asks.
async function lines(
    asked: readonly (readonly [handler: Handler, input: string])[],
    asker = background(),
): Promise<readonly string[]> {
    const seen: string[] = [];
    const calls = guarded(new One(), background(), {
        calls: asked.map(([handler]) => handler),
        gated: (handler) => handler,
        keep: async (context, name) => {
            seen.push(`${name} ${recordedTarget(context) ?? 'none'}`);
            await Promise.resolve();
        },
        log: kept(),
        now: () => 0,
    });
    for (const [i, each] of calls.entries()) {
        await settled(each.invoke(asker, asked[i]?.[1] ?? '{}'));
    }
    return seen;
}

describe('lined', () => {
    test('a rename leaves its line, about the machine it names', async () => {
        // Given - the rename of a machine, and the choice of the file another follows
        const rename = naming('machines.edit', ['machine', 'name'], answers);
        const follow = naming('machinefile.follow', ['machine'], answers);

        // When - each is asked of its machine
        const seen = await lines([
            [rename, '{"machine":"dev","name":"Dev Linux"}'],
            [follow, '{"machine":"lab"}'],
        ]);

        // Then - each has its line, about its machine
        expect(seen).toStrictEqual(['machines.edit dev', 'machinefile.follow lab']);
    });

    test('an act nobody listed leaves a line, and a read none', async () => {
        // Given - an act of a name no table holds, and a read
        const water = change('garden.water', answers);
        const look = read('look', answers);

        // When - both are asked
        const seen = await lines([
            [water, '{}'],
            [look, '{}'],
        ]);

        // Then - the act alone is written
        expect(seen).toStrictEqual(['garden.water none']);
    });

    test.each([
        ['dev:/tmp/a', 'lab:/tmp/b', 'machines.cp lab'],
        ['lab:/tmp/b', 'dev:/tmp/a', 'machines.cp lab'],
        ['box:/tmp/c', 'lab:/tmp/b', 'machines.cp lab'],
        ['dev:/tmp/a', 'dev:/tmp/b', 'machines.cp dev'],
    ])(
        'a copy dev asks from %s to %s is about the other machine',
        async (source, destination, line) => {
            // Given - the copy
            const copy = naming('machines.cp', ['source', 'destination'], answers);

            // When - dev asks it
            const seen = await lines(
                [[copy, JSON.stringify({ destination, source })]],
                callingAs(background(), dev),
            );

            // Then - its line says where it went
            expect(seen).toStrictEqual([line]);
        },
    );

    test('a choice made for every machine is about none of them', async () => {
        // Given - a setting chosen for all the machines
        const choice = naming('settings.set', ['machine', 'all'], answers);

        // When - it is asked, from one of them
        const seen = await lines([[choice, '{"machine":"dev","all":"true"}']]);

        // Then - its line names no single one
        expect(seen).toStrictEqual(['settings.set none']);
    });

    test('a choice made for every machine names none, even when what it did says one', async () => {
        // Given - a setting whose run says the machine it was asked from
        const choice = naming('settings.set', ['machine', 'all'], answers);
        const saying: Handler = {
            invoke: async (context, input, each) => {
                recordTarget(context, 'settings.set', 'dev');
                return await choice.invoke(context, input, each);
            },
            meta: () => choice.meta(),
        };

        // When - it is asked for every machine, then for that one
        const seen = await lines([
            [saying, '{"machine":"dev","all":"true"}'],
            [saying, '{"machine":"dev"}'],
        ]);

        // Then - the choice of that one alone names it
        expect(seen).toStrictEqual(['settings.set none', 'settings.set dev']);
    });

    test.each(Object.keys(excused))('%s is excused, and leaves no line', (name) => {
        // Given - the act as it is declared, with no word asked
        const meta = change(name, answers).meta();

        // Then - it has no line
        expect(lined(meta)).toBe(false);
    });
});
