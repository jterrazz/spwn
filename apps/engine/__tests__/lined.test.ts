import type { Handler } from '@spwn/core/kernel/call/call';
import { background, recordedTarget, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { excused, lined } from '../lined.ts';
import { kept } from './__setup__/ground.ts';
import { change, naming, read, settled } from './__setup__/specimens.ts';

const answers = async (): Promise<unknown> => await Promise.resolve({});

// value: the lines the journal kept of calls asked in turn, each by its name and the machine it is about.
async function lines(
    asked: readonly (readonly [handler: Handler, input: string])[],
): Promise<readonly string[]> {
    const seen: string[] = [];
    const calls = guarded(new One(), background(), {
        calls: asked.map(([handler]) => handler),
        keep: async (context, name) => {
            seen.push(`${name} ${recordedTarget(context) ?? 'none'}`);
            await Promise.resolve();
        },
        log: kept(),
        now: () => 0,
    });
    for (const [i, each] of calls.entries()) {
        await settled(each.invoke(background(), asked[i]?.[1] ?? '{}'));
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
