import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';

const context = background();

// value: a lease the hypervisor still answers, whatever the guest does.
const stale: Technology['address'] = async () => await Promise.resolve('192.168.64.9');

describe('leased', () => {
    test("the address a share reaches is the lease list's for a guest that runs: never the wire's, and none for a stopped guest whatever its lease says", async () => {
        // Given - dev running behind the Mac, leased there and on the network, and lab stopped, its lease still answered
        const running = new Technology({ name: 'dev', running: true })
            .leases('dev', 'behind', '192.168.64.5')
            .leases('dev', 'bridged', '10.0.0.5');
        const stopped = Object.assign(new Technology({ name: 'lab' }), { address: stale });

        // When - each is asked where a share reaches it
        const dev = await over(running).leased(context, 'dev');
        const lab = await over(stopped).leased(context, 'lab');

        // Then - dev's lease, asked of the lease list alone, and none for lab
        expect([dev, running.asked(), lab]).toStrictEqual([
            '192.168.64.5',
            ['address dev behind'],
            '',
        ]);
    });
});
