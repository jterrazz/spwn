import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { full } from '../../../../hypervisor/contract/modes.ts';
import {
    bridged,
    lockable,
    lockedAgain,
    order,
} from '../../../__tests__/machine/lockdown/lockable.ts';
import { code, owned } from '../../../__tests__/machine/owned.ts';
import { twoMacs, unlocked, unready } from '../../../contract/modes.ts';

const context = background();

describe('slow', () => {
    test('a good machine whose boot is slow is asked again until it answers, then locked down', async () => {
        // Given - a machine locked once, whose next boot answers nothing, then no key, then no dial until its network and its sshd are up
        const l = lockable();
        await l.host.create(context, order);
        await l.host.start(context, 'mac-1');
        await l.host.stop(context, 'mac-1');
        const { inside } = l.technology;
        const early = [
            { exit: 1, output: '' },
            { exit: 0, output: '' },
        ];
        l.technology.inside = async (name, command, signal) => {
            const first = command.includes('/bin/cat') ? early.shift() : undefined;
            return first ?? (await inside?.(name, command, signal)) ?? { exit: 1, output: '' };
        };
        const taken = l.host.keys;
        const unheard = ['EHOSTUNREACH', 'ENETUNREACH', 'EHOSTDOWN', 'ECONNREFUSED'];
        let dials = 0;
        l.host.keys = {
            install: async (asked, system) => (await taken?.install(asked, system)) ?? [],
            prove: async (asked, address, hostKey) => {
                dials += 1;
                const why = unheard.shift();
                if (why !== undefined) {
                    throw Object.assign(new Error('unheard'), { cause: { code: why } });
                }
                await taken?.prove(asked, address, hostKey);
            },
        };
        Object.assign(l.host, { boot: 5000 });
        const before = l.ran.length;

        // When - it is started again
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - it is locked down as at any start, and on the network
        expect([
            started,
            early.length,
            dials,
            l.ran.slice(before),
            bridged(l.technology),
        ]).toStrictEqual(['', 0, 5, lockedAgain, ['en0', true]]);
    });

    test('a machine that never answers within its boot is said not ready, never unlocked, and is not to be deleted', async () => {
        // Given - a guest whose agent answers nothing, then one that leases no address
        const l = lockable();
        l.technology.inside = async () => await Promise.resolve({ exit: 1, output: '' });
        await l.host.create(context, order);
        const none = new Technology({ disk: 256, name: 'macos' }).mac('macos');
        const unleased = owned(none, inProcess());
        unleased.locks = async () => await Promise.resolve(true);
        await unleased.create(context, order);

        // When - each is started
        const silent = await code(l.host.start(context, 'mac-1'));
        const lost = await code(unleased.start(context, 'mac-1'));

        // Then - both stopped off the network and said not ready, and no repair of a start says to delete the machine
        expect([silent, bridged(l.technology), lost, none.where('mac-1')]).toStrictEqual([
            unready.code,
            ['', false],
            unready.code,
            '',
        ]);
        expect(`${unready.repair} ${unlocked.repair}`).not.toContain('delete');
    });

    test('a machine macOS refuses beside the two it runs says so, in its private boot and while its key is waited for', async () => {
        // Given - a machine locked down whose address never comes since macOS ended its run, and one behind the Mac whose agent says the same
        const l = lockable();
        await l.host.create(context, order);
        l.technology.address = async () => await Promise.reject(full.of('mac-1'));
        const plain = new Technology({ disk: 256, name: 'macos' }).mac('macos');
        plain.exec = async () => await Promise.reject(full.of('mac-1'));
        const behind = owned(plain, inProcess());
        await behind.create(context, { ...order, network: 'nat' });

        // When - each is started
        const locked = await code(l.host.start(context, 'mac-1'));
        const unkeyed = await code(behind.start(context, 'mac-1'));

        // Then - both say that two macOS guests run already, and neither is left running
        expect([locked, unkeyed, l.technology.where('mac-1'), plain.where('mac-1')]).toStrictEqual([
            twoMacs.code,
            twoMacs.code,
            '',
            '',
        ]);
    });
});
