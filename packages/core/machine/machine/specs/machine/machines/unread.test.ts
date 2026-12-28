import { background } from '../../../../../kernel/confirmation/context.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { unshared } from '../../../internal/domain/machine.ts';

const context = background();

describe('unread', () => {
    test('a machine whose guest cannot be looked at is shown unread, never proved', async () => {
        // Given - a kept machine, on a host that cannot say whose its guest is
        const looked = Object.assign(new Host({ name: 'dev', state: 'stopped' }), {
            proof: async () => await Promise.reject(new Error('no hypervisor answers')),
        });

        // When - it is shown
        const shown = await new Machines({ host: looked, pages: [], unshared }).read(context, {
            name: 'dev',
        });

        // Then - it is shown all the same, and says its guest was not read
        expect(shown).toMatchObject({ id: 'dev', proof: 'unread' });
    });
});
