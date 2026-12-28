import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import type { Outcome } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { over } from '../../../composition.ts';
import type { Share, Start } from '../../../contract/hypervisor.ts';
import { unlocked } from '../../../contract/modes.ts';

const context = background();

// value: a stopped guest that leases 192.168.64.5 behind the Mac and 10.0.0.5 on the network.
function macOS(): Technology {
    return new Technology({ name: 'dev' })
        .leases('dev', 'behind', '192.168.64.5')
        .leases('dev', 'bridged', '10.0.0.5');
}

// value: a start behind the Mac with the lockdown given, and the folder given when one is.
function locked(lockdown: Lockdown, shares: readonly Share[] = []): Start {
    return { lockdown, network: 'behind', shares };
}

const folder: Share = { folder: '/srv/src', readOnly: false, tag: 'spwn-1' };

describe('behind', () => {
    test('a start behind the Mac with a lockdown locks the guest on its run there and keeps it behind the Mac, never bridged', async () => {
        // Given - a stopped guest and a lockdown that locks
        const technology = macOS();
        const lockdown = new Lockdown();

        // When - it is started behind the Mac with the lockdown
        await over(technology).start(context, 'dev', locked(lockdown));

        // Then - it booted behind the Mac once, was locked there, and still runs there
        expect([technology.asked(), lockdown.asked(), technology.where('dev')]).toStrictEqual([
            ['boot dev', 'address dev behind'],
            ['dev at 192.168.64.5'],
            'behind',
        ]);
    });

    test('a guest started behind the Mac with a lockdown and folders is handed them only on a boot after its lockdown, behind the Mac', async () => {
        // Given - a stopped guest and a folder to share
        const technology = macOS();

        // When - it is started behind the Mac with a lockdown and the folder
        await over(technology).start(context, 'dev', locked(new Lockdown(), [folder]));

        // Then - the locked run had no folder; it was stopped, then booted behind the Mac with it
        expect([technology.asked(), technology.where('dev')]).toStrictEqual([
            ['boot dev', 'address dev behind', 'stop dev', 'boot dev share /srv/src spwn-1'],
            'behind',
        ]);
    });

    test.each([
        ['cut', 'cut'],
        ['no marker read', 'unmarked'],
    ] as const)(
        'a guest whose lockdown behind the Mac ends unlocked is stopped there and refused: %s',
        async (_, ends: Outcome) => {
            // Given - a stopped guest, a folder, and a lockdown that ends without its marker
            const technology = macOS();
            const asked = locked(new Lockdown(ends), [folder]);

            // When - it is started behind the Mac
            const said = await code(over(technology).start(context, 'dev', asked));

            // Then - it is refused unlocked, stopped, and never booted with the folder
            expect([said, technology.asked(), technology.where('dev')]).toStrictEqual([
                unlocked.code,
                ['boot dev', 'address dev behind', 'stop dev'],
                '',
            ]);
        },
    );
});
