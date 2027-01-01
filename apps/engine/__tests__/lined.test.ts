import type { Gated } from '@spwn/core/engine/engine/contract/scoped';
import type { Handler } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import {
    background,
    recordedTarget,
    recordTarget,
    withCancel,
} from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { guarded, One } from '../guarded.ts';
import { excused, lined } from '../lined.ts';
import { dev } from './support/doored.ts';
import { kept } from './support/ground.ts';
import { change, leaked, naming, read, settled } from './support/specimens.ts';

const answers = async (): Promise<unknown> => await Promise.resolve({});
const fails = async (): Promise<unknown> => await Promise.reject(new Error('it broke'));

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
        ['box:/tmp/c', 'lab:/tmp/b', 'machines.cp box to lab'],
        ['dev:/tmp/a', 'dev:/tmp/b', 'machines.cp dev'],
        ['lab:/tmp/c', 'lab:/tmp/b', 'machines.cp lab'],
    ])(
        'a copy dev asks from %s to %s is about the other machines, done or failed',
        async (source, destination, line) => {
            // Given - the copy
            const ends = ['source', 'destination'];
            const input = JSON.stringify({ destination, source });
            const copy = naming('machines.cp', ends, answers);
            const broken = naming('machines.cp', ends, fails);

            // When - dev asks it, and it ends, then breaks midway
            const seen = await lines(
                [
                    [copy, input],
                    [broken, input],
                ],
                callingAs(background(), dev),
            );

            // Then - each line says where it went
            expect(seen).toStrictEqual([line, line]);
        },
    );

    test.each(['machine-dev:/tmp/a', 'work:/tmp/a'])(
        'a copy a machine asks from itself as %s is about the other alone, by its id or its name',
        async (source) => {
            // Given - a copy out of the machine dev, whose owner named it work
            const input = JSON.stringify({ destination: 'lab:/tmp/b', source });
            const copy = naming('machines.cp', ['source', 'destination'], answers);

            // When - it asks it
            const asker = callingAs(background(), { ...dev, id: 'machine-dev', name: 'work' });
            const seen = await lines([[copy, input]], asker);

            // Then - the line says where it went
            expect(seen).toStrictEqual(['machines.cp lab']);
        },
    );

    test('a copy cut midway is one line, kept once what it wrote is taken away, though dev is answered at once', async () => {
        // Given - a copy from box to lab, which takes a moment to end, behind a gate that cuts what it let past
        const began = Promise.withResolvers<true>();
        const gone = Promise.withResolvers<true>();
        const written = Promise.withResolvers<readonly unknown[]>();
        const copy = naming('machines.cp', ['source', 'destination'], async () => {
            began.resolve(true);
            await gone.promise;
            throw leaked.of('lab:/tmp/b');
        });
        const cut = Promise.withResolvers<never>();
        const gated: Gated = (handler) => ({
            invoke: async (context, raw) => {
                const [own, stop] = withCancel(context);
                const ran = handler.invoke(own, raw);
                return await Promise.race([ran, cut.promise]).finally(stop);
            },
            meta: () => handler.meta(),
        });
        const [asked] = guarded(new One(), background(), {
            calls: [copy],
            gated,
            keep: async (context, name, error, detail) => {
                const why = from(error).mode.code;
                written.resolve([name, recordedTarget(context), why, detail?.begun]);
                await Promise.resolve();
            },
            log: kept(),
            now: () => 0,
        });

        // When - what let it is over, then the copy has cleaned up
        const input = '{"source":"box:/tmp/a","destination":"lab:/tmp/b"}';
        const asker = callingAs(background(), dev);
        const answered = settled(asked?.invoke(asker, input));
        await began.promise;
        cut.reject(new Error('the scope is withdrawn'));
        const said = await answered;
        gone.resolve(true);

        // Then - dev read why, and the line names both ends and its reason
        expect(String(said)).toContain('the scope is withdrawn');
        await expect(written.promise).resolves.toStrictEqual([
            'machines.cp',
            'box to lab',
            leaked.code,
            true,
        ]);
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

    test('a session a machine could not open leaves a line, and one a person could not open none', async () => {
        // Given - the two ways into a machine, one that answers and one that fails
        const inputs = ['machine', 'command'];
        const broken = naming('machines.exec', inputs, fails);
        const opened = naming('machines.exec', inputs, answers);
        const input = '{"machine":"lab","command":"whoami"}';

        // When - dev asks both, then the owner
        const asked = [
            [broken, input],
            [opened, input],
        ] as const;
        const seen = [await lines(asked, callingAs(background(), dev)), await lines(asked)];

        // Then - the one that failed for dev alone is a line, about its machine
        expect(seen).toStrictEqual([['machines.exec lab'], []]);
    });

    test.each(Object.keys(excused))('%s is excused, and leaves no line', (name) => {
        // Given - the act as it is declared, with no word asked
        const meta = change(name, answers).meta();

        // Then - it has no line
        expect(lined(meta)).toBe(false);
    });
});
