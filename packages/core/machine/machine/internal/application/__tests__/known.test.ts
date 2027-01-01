import { callingAs } from '../../../../../kernel/call/caller.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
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
});
