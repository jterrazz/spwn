import { callingAs } from '../../../../../kernel/call/caller.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { untold } from '../../../../../kernel/confirmation/known.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { unshared } from '../../domain/machine.ts';
import { meant } from '../known.ts';
import { Machines } from '../machines.ts';

describe('known', () => {
    test('a machine that gives no mark deletes nothing, and a person is asked the name instead', async () => {
        // Given - lab, and the same delete asked with no mark by its owner and by dev
        const host = Object.assign(new Host({ name: 'lab', state: 'stopped' }), {
            creation: async () => await Promise.resolve('lab@20261130T000000Z'),
        });
        const machines = new Machines({ host, pages: [], unshared });
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };

        // When - each asks it
        const person = meant(machines, background(), { name: 'lab' });
        const machine = meant(machines, callingAs(background(), dev), { name: 'lab' });

        // Then - dev alone is refused here
        await expect(person).resolves.toBeUndefined();
        await expect(machine).rejects.toThrow('lab');
    });

    test.each([
        ['says no creation', { creation: async () => await Promise.resolve('') }],
        ['keeps none', {}],
    ])('a machine deletes none whose record %s, whatever mark it gives', async (_what, more) => {
        // Given - lab, which nothing tells from the next one of its name
        const host = Object.assign(new Host({ name: 'lab', state: 'stopped' }), more);
        const machines = new Machines({ host, pages: [], unshared });
        const dev = callingAs(background(), { creation: 'dev@20261130T000000Z', id: 'dev' });

        // When - dev deletes it with no mark, and with one
        const answers = await Promise.allSettled([
            meant(machines, dev, { name: 'lab' }),
            meant(machines, dev, { name: 'lab', seen: '0123456789abcdef' }),
        ]);

        // Then - both are told it has no mark, never to read it again
        const { message } = untold.of('lab');
        const said = answers.map((one) => (one.status === 'rejected' ? String(one.reason) : ''));
        expect(said.map((one) => one.includes(message))).toStrictEqual([true, true]);
    });
});
