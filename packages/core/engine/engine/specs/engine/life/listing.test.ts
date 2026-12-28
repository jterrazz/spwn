import { background, value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { minute, settledTurns, timers } from '../../../__tests__/engine/life/beating.ts';
import { Beats, listBound } from '../../../internal/application/beats.ts';

const look = Symbol('the look of the proof');

describe('listing', () => {
    test('a list cut at its bound keeps the names of the one before, and says nothing when it answers late', async () => {
        // Given - a fleet whose second list answers only once let go, after its cut, and every other one at once
        const late = Promise.withResolvers<readonly string[]>();
        let lists = 0;
        const asked: string[] = [];
        const { after, pass } = timers();
        const beats = new Beats({
            after,
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return lists === 2 ? await late.promise : await Promise.resolve(['dev']);
            },
            stopped: async (_context, machine) => {
                asked.push(machine);
                return await Promise.resolve(false);
            },
        });

        // When - dev is seen, the second list is cut at its bound, answers late, and a third beat comes
        await beats.tick(background(), 0);
        const second = beats.tick(background(), minute);
        await settledTurns();
        await pass(listBound);
        await second;
        late.resolve(['ghost']);
        await settledTurns();
        await beats.tick(background(), 2 * minute);

        // Then - dev was beaten at both beats, and the ghost never was
        expect(asked).toStrictEqual(['dev', 'dev']);
    });

    test('a tick shares one look with the names, each machine and each reading, and a job that acts opens its machine on it too', async () => {
        // Given - three machines, a reading and an act, and the look each question was asked with
        const looks: string[] = [];
        const tell = (what: string, context: Context): void => {
            looks.push(`${what} ${String(value(context, look))}`);
        };
        const beats = new Beats({
            first: async (context) => {
                tell('first', context);
                await Promise.resolve();
            },
            jobs: [
                {
                    applies: async (context) => {
                        tell('gate', context);
                        return await Promise.resolve(true);
                    },
                    every: 60,
                    name: 'reads',
                    run: async (context) => {
                        tell('reads', context);
                        await Promise.resolve();
                    },
                },
                {
                    acts: { bound: 60 },
                    every: 60,
                    name: 'acts',
                    run: async (context) => {
                        tell('acts', context);
                        await Promise.resolve();
                    },
                },
            ],
            lane: { busy: () => false },
            looking: (context, shared = true) =>
                withValue(context, look, shared ? `shared ${String((taken += 1))}` : 'own'),
            names: async (context) => {
                tell('names', context);
                return await Promise.resolve(['dev', 'lab', 'ops']);
            },
            stopped: async (context) => {
                tell('stopped', context);
                return await Promise.resolve(false);
            },
        });

        // When - the machines are seen, then beaten a minute later
        let taken = 0;
        await beats.tick(background(), 0);
        looks.splice(0);
        await beats.tick(background(), minute);

        // Then - that minute's tick has one look of its own, and only what is done first stands outside it
        expect([...new Set(looks)].toSorted()).toStrictEqual([
            'acts shared 2',
            'first undefined',
            'gate shared 2',
            'names shared 2',
            'reads shared 2',
            'stopped shared 2',
        ]);
    });
});
