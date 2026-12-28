import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keep, made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { noMachine, notRunning } from '../../../contract/modes.ts';

const context = background();

// value: the engine's own fleet over two guests that run, each with a stamp the proof moves, and its lists counted.
function fleeted(stamped = true) {
    const shelf = inProcess();
    keep(shelf, 'dev', 'linux');
    keep(shelf, 'lab', 'linux');
    const technology = new Technology(
        { name: 'dev', running: true },
        { name: 'lab', running: true },
    );
    const hypervisor = fake(technology);
    const stamps = new Map([
        ['dev', 'held'],
        ['lab', 'held'],
    ]);
    const count = { lists: 0 };
    const counted = new Proxy(hypervisor, {
        get: (target, key): unknown => {
            if (key === 'stamp') {
                return async (_: unknown, id: string) =>
                    await Promise.resolve(stamped ? stamps.get(id) : undefined);
            }
            if (key === 'guests') {
                return async (asked: Context) => {
                    count.lists += 1;
                    const guests = await target.guests(asked);
                    asked.signal.throwIfAborted();
                    return guests;
                };
            }
            const found: unknown = Reflect.get(target, key, target);
            return typeof found === 'function' ? found.bind(target) : found;
        },
    });
    const fleet = own({
        clock: () => made,
        open: async () => await Promise.resolve(counted),
        shelf,
    });
    const run = async (name: string): Promise<string> =>
        await code(fleet.run(context, name, ['motd']));
    return { count, fleet, run, shelf, stamps, technology };
}

describe('commanded', () => {
    test('twenty commands on two machines that did not change take one list', async () => {
        // Given - ten commands on each of two machines, one after the other
        const { count, run } = fleeted();
        const said: string[] = [];
        for (let turn = 0; turn < 10; turn += 1) {
            said.push(await run('dev'), await run('lab'));
        }

        // Then - each ran, for one list
        expect([new Set(said), count.lists]).toStrictEqual([new Set(['']), 1]);
    });

    test('a machine stopped, deleted or started since the last list is listed again', async () => {
        // Given - a command on each, then dev stopped and lab deleted by another hand
        const { count, run, stamps, technology } = fleeted();
        await run('dev');
        await technology.stop(context, 'dev');
        await technology.stop(context, 'lab');
        await technology.delete(context, 'lab');
        stamps.set('dev', 'free');
        stamps.delete('lab');

        const refused = [await run('dev'), await run('lab'), count.lists];

        // When - dev is started again
        await technology.boot(context, 'dev', []);
        stamps.set('dev', 'held again');

        // Then - neither was run on, each by its own list; dev then runs by one list more, which the next shares
        expect(refused).toStrictEqual([notRunning.code, noMachine.code, 3]);
        expect([await run('dev'), await run('dev'), count.lists]).toStrictEqual(['', '', 4]);
    });

    test('a record changed since the last list, and a guest with no stamp, are listed again', async () => {
        // Given - a command on dev, then dev named otherwise in its record
        const { count, run, shelf } = fleeted();
        await run('dev');
        keep(shelf, 'dev', 'linux', 'work');
        const renamed = [await run('dev'), count.lists, await run('work'), count.lists];
        const blind = fleeted(false);
        await blind.run('dev');
        await blind.run('dev');

        // Then - dev runs by a second list, which its new name shares, and a guest with no stamp is listed each time
        expect([renamed, blind.count.lists]).toStrictEqual([['', 2, '', 2], 2]);
    });

    test('a list ended with the call that asked it is asked again by the others that share it', async () => {
        // Given - one shared look, and two calls that ask it at once, the first ended before the list answered
        const { count, fleet } = fleeted();
        const shared = fleet.engines.looking(context);
        const [ended, end] = withCancel(shared);
        const first = code(fleet.names(ended));
        const second = fleet.names(shared);
        end();

        // Then - the first is ended, the second lists for itself, and the next shares that list
        expect([
            (await first) === '',
            await second,
            await fleet.names(shared),
            count.lists,
        ]).toStrictEqual([false, ['dev', 'lab'], ['dev', 'lab'], 2]);
    });
});
