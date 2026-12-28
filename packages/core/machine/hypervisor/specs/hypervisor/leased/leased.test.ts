import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { over } from '../../../composition.ts';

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

    test.each([
        [
            'a guest behind the Mac is found at its lease, the network never asked',
            'behind',
            '192.168.64.5',
            [['behind', 5]],
        ],
        [
            'a guest not found behind the Mac is read once on the network, without a second wait',
            'behind',
            '',
            [
                ['behind', 5],
                ['bridged', 0],
            ],
        ],
        [
            'a guest on the network is asked for there first, then read once behind the Mac',
            'bridged',
            '192.168.64.5',
            [
                ['bridged', 5],
                ['behind', 0],
            ],
        ],
        [
            'a guest whose network is not known is asked for on the network first',
            undefined,
            '192.168.64.5',
            [
                ['bridged', 5],
                ['behind', 0],
            ],
        ],
    ] as const)('%s', async (_, on, lease, want) => {
        // Given - dev running, leased behind the Mac or nowhere, each ask written down with its wait
        const asked: unknown[] = [];
        const technology = Object.assign(new Technology({ name: 'dev', running: true }), {
            address: async (_context: Context, _name: string, network: string, wait: number) => {
                asked.push([network, wait]);
                return await Promise.resolve(network === 'behind' ? lease : '');
            },
        });

        // When - it is located, on the network its record names
        const located = await over(technology).located(context, 'dev', on);

        // Then - its lease, asked in that order, one wait at most
        expect([located, asked]).toStrictEqual([lease, [...want]]);
    });
});
