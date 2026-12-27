import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { over } from '../../../composition.ts';
import type { Start } from '../../../contract/hypervisor.ts';
import { unlocked } from '../../../contract/modes.ts';

const context = background();

// value: every pending step of the proof let go first, so what waits on a held stop is waiting.
async function pending(): Promise<void> {
    for (let turn = 0; turn < 200; turn += 1) {
        await Promise.resolve();
    }
}

// value: a start onto the network with a lockdown of its own that locks.
function locking(): Start {
    return { lockdown: new Lockdown(), network: 'bridged', shares: [] };
}

describe('proof', () => {
    test('a guest its lockdown leaves as its disk takes nothing stays in its private run, never bridged nor handed a share', async () => {
        // Given - a guest whose lockdown could not be written
        const technology = new Technology({ name: 'dev' })
            .leases('dev', 'behind', '192.168.64.5')
            .leases('dev', 'bridged', '10.0.0.5');
        const lockdown = new Lockdown('stays');
        const shares = [{ folder: '/code', readOnly: false, tag: 'code' }];

        // When - it is started onto the network with a folder
        const started = await code(
            over(technology).start(context, 'dev', { lockdown, network: 'bridged', shares }),
        );

        // Then - it runs behind the Mac, by the one boot that was handed nothing
        expect([started, technology.asked(), technology.where('dev')]).toStrictEqual([
            '',
            ['boot dev', 'address dev behind'],
            'behind',
        ]);
    });

    test('a start onto the network never takes the proof another run of its guest read', async () => {
        // Given - two starts of dev onto the network, each held in its stop once the proof of its own run is read
        const technology = new Technology({ name: 'dev' })
            .leases('dev', 'behind', '192.168.64.5')
            .leases('dev', 'bridged', '10.0.0.5')
            .holdingStops(2);
        const hypervisor = over(technology);
        const first = code(hypervisor.start(context, 'dev', locking()));
        await pending();
        const second = code(hypervisor.start(context, 'dev', locking()));
        await pending();

        // When - the first stop answers, then the second
        technology.letStop();
        await pending();
        technology.letStop();

        // Then - the first finds the proof of the second's run and is refused; the second finds none; none bridged
        expect([
            await first,
            await second,
            technology.asked(),
            technology.where('dev'),
        ]).toStrictEqual([
            unlocked.code,
            unlocked.code,
            [
                'boot dev',
                'address dev behind',
                'stop dev',
                'boot dev',
                'address dev behind',
                'stop dev',
            ],
            '',
        ]);
    });

    test('a start behind the Mac drops the proof a start onto the network read, so that start is refused', async () => {
        // Given - a start of dev onto the network, held in its stop once the proof of its own run is read
        const technology = new Technology({ name: 'dev' })
            .leases('dev', 'behind', '192.168.64.5')
            .leases('dev', 'bridged', '10.0.0.5')
            .holdingStops(1);
        const hypervisor = over(technology);
        const first = code(hypervisor.start(context, 'dev', locking()));
        await pending();

        // When - dev is started behind the Mac, then the held stop answers
        const behindTheMac = await code(
            hypervisor.start(context, 'dev', {
                lockdown: undefined,
                network: 'behind',
                shares: [],
            }),
        );
        technology.letStop();

        // Then - the start onto the network finds no proof, is refused and cut, and the guest is never bridged
        expect([
            behindTheMac,
            await first,
            technology.asked(),
            technology.where('dev'),
        ]).toStrictEqual([
            '',
            unlocked.code,
            ['boot dev', 'address dev behind', 'stop dev', 'boot dev', 'stop dev'],
            '',
        ]);
    });
});
