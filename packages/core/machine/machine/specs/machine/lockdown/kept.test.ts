import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bridged, lockable, order, rooted } from '../../../__tests__/machine/lockdown/lockable.ts';
import { code } from '../../../__tests__/machine/owned.ts';
import { unlocked } from '../../../contract/modes.ts';
import { barred, closed, laid } from '../../../internal/infrastructure/own/closing.ts';
import { writable } from '../../../internal/infrastructure/own/full.ts';

const context = background();

// value: a Mac whose guest refuses one step of its lockdown while its disk answers `disk`, until it is `mended`.
function failing(step: Admin, disk: number) {
    let mended = false;
    const l = lockable(async (line) => {
        await Promise.resolve();
        if (mended || (line !== rooted(step) && line !== rooted(writable))) {
            return;
        }
        return { errors: '', exit: line === rooted(step) ? 1 : disk, output: '' };
    });
    return {
        ...l,
        mend: (): void => {
            mended = true;
        },
    };
}

// value: the networks a machine is looked for on, in the order they are asked.
async function looked(l: ReturnType<typeof failing>): Promise<readonly string[]> {
    const before = l.technology.asked().length;
    await l.host.address(context, 'mac-1');
    return l.technology
        .asked()
        .slice(before)
        .filter((line) => line.startsWith('address mac-1 '));
}

describe('kept', () => {
    test.each([
        ['full, as sign-in by password is turned off', barred, 4, 'Free some room in it'],
        ['read-only, as its own way is laid', laid, 5, 'Make it writable again'],
        ['full, as its password is changed', closed, 4, 'Free some room in it'],
    ])(
        'a machine whose disk is %s runs behind the Mac, is told why, and is locked down once it can be',
        async (_when, step, disk, words) => {
            // Given - a machine asked onto the network, whose guest cannot write that step
            const l = failing(step, disk);
            await l.host.create(context, order);

            // When - it is started, then stopped, mended and started again
            const first = await code(l.host.start(context, 'mac-1'));
            const told = l.host.told('mac-1') ?? '';
            const where = bridged(l.technology);
            const address = await l.host.address(context, 'mac-1');
            await l.host.stop(context, 'mac-1');
            l.mend();
            const then = await code(l.host.start(context, 'mac-1'));

            // Then - on, never bridged, dialed behind the Mac, its owner told; then locked down and on the network
            expect([first, where, address]).toStrictEqual(['', ['behind', false], '192.168.64.5']);
            expect([told.includes('is not locked down'), told.includes(words)]).toStrictEqual([
                true,
                true,
            ]);
            expect([
                then,
                l.technology.where('mac-1'),
                l.host.told('mac-1')?.includes('not locked'),
                await l.host.address(context, 'mac-1'),
            ]).toStrictEqual(['', 'en0', false, '10.0.0.5']);
        },
    );

    test('a machine left behind the Mac is found there by an engine that did not start it', async () => {
        // Given - a machine asked onto the network, left behind the Mac, and an engine that holds nothing of its start
        const l = failing(closed, 4);
        await l.host.create(context, order);
        await l.host.start(context, 'mac-1');
        l.host.onNetwork.closed('mac-1');

        // When - its address is asked
        const address = await l.host.address(context, 'mac-1');

        // Then - the one behind the Mac
        expect(address).toBe('192.168.64.5');
    });

    test('a machine is looked for first where its last start left it, so no wait is spent on the other network', async () => {
        // Given - a machine left behind the Mac, whose disk then has room
        const l = failing(closed, 4);
        await l.host.create(context, order);
        await l.host.start(context, 'mac-1');

        // When - it is looked for, then again once started onto the network
        const left = await looked(l);
        await l.host.stop(context, 'mac-1');
        l.mend();
        await l.host.start(context, 'mac-1');
        const then = await looked(l);

        // Then - behind the Mac alone, then never there
        expect([left, then.includes('address mac-1 behind')]).toStrictEqual([
            ['address mac-1 behind'],
            false,
        ]);
        expect(l.host.onNetwork.isStaying('mac-1')).toBe(false);
    });

    test('a step that fails on a disk that can be written still stops the machine', async () => {
        // Given - a guest that refuses its closing, with room on its disk
        const l = failing(closed, 0);
        await l.host.create(context, order);

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - refused as before, and off
        expect([started, bridged(l.technology)]).toStrictEqual([unlocked.code, ['', false]]);
    });
});
