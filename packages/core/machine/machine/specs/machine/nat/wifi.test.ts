import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { deviceLine, lined } from '../../../__tests__/machine/keyed.ts';
import { made, sudoer } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import type { Shell } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';

const context = background();

// value: where each guest is behind the Mac, and where dev answers once bridged onto the Mac's Wi-Fi.
const behind = new Map([
    ['dev', '192.168.64.5'],
    ['bench', '192.168.64.6'],
    ['lab', '192.168.64.7'],
    ['other', '192.168.64.8'],
]);
const fresh = '192.168.1.7';

// value: the shell each guest's lockdown dials, whose every command answers 0: its login by this Mac's key.
const login: Shell = {
    close: async () => {
        await Promise.resolve();
    },
    run: async () => await Promise.resolve({ errors: '', exit: 0, output: new Uint8Array() }),
};

// value: a Mac whose only uplink en0 is Wi-Fi, and whose image `base` runs macOS and declares a lockdown, over the
// hypervisor's own sequence on a technology held in memory: each guest leases its address behind the Mac, dev answers
// on the network at its fresh address once bridged, and the first dial at each address behind the Mac is its
// lockdown's.
function mac(): { readonly technology: Technology; readonly words: Words } {
    const technology = new Technology({ disk: 300, name: 'base' }).mac('base');
    for (const [name, address] of behind) {
        technology.leases(name, 'behind', address);
    }
    technology.near.wifi.add('en0');
    technology.near.lay('dev', [], [{ address: fresh, expires: 1200 }]);
    technology.inside = async (name, command) => {
        if (command.includes('/sbin/shutdown')) {
            technology.halt(name);
        }
        return await Promise.resolve(
            command.includes('/bin/cat')
                ? { exit: 0, output: `${hostKey} root@guest\n` }
                : { exit: 0, output: '' },
        );
    };
    const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.2.0'));
    const hypervisor = fake(technology);
    const locked = new Set<string>();
    const [device] = deviceLine();
    const fleet = own({
        clock: () => made,
        key: lined(device),
        locks: async (_context: Context, image: string) => await Promise.resolve(image === 'base'),
        open: async () => await Promise.resolve(hypervisor),
        programs: new Map([['macos', shippedOf('0.2.0')]]),
        reach: async (_context, address) => {
            if ([...behind.values()].includes(address) && !locked.has(address)) {
                locked.add(address);
                return await Promise.resolve(login);
            }
            return await Promise.resolve(guest);
        },
        root: sudoer,
        shelf: inProcess(),
    });
    return { technology, words: new Words({ calls: fleet.calls, name: 'spwn' }) };
}

// value: what the start of a machine made under that name on that network said: its exit and its words.
async function startedAs(words: Words, name: string, network: string): Promise<string> {
    await words.told(context, [
        'machines',
        'create',
        name,
        '--image',
        'base',
        '--network',
        network,
    ]);
    const [exit, , said] = await words.told(context, ['machines', 'start', name]);
    return `${String(exit)} ${said.split(':')[0] ?? ''}`.trim();
}

describe('wifi', () => {
    test('a NAT machine starts behind the Mac while a bridged one holds the Wi-Fi, and never crowds the bridged one', async () => {
        // Given - a Mac whose only uplink is Wi-Fi
        const { technology, words } = mac();

        // When - bench nat, dev bridged beside it, then lab nat alone beside dev, then other bridged (two macOS at most)
        const bench = await startedAs(words, 'bench', 'nat');
        const dev = await startedAs(words, 'dev', 'bridged');
        await words.told(context, ['machines', 'stop', 'bench', '--yes']);
        const lab = await startedAs(words, 'lab', 'nat');
        const where = ['dev', 'lab'].map((name) => technology.where(name));
        await words.told(context, ['machines', 'stop', 'lab', '--yes']);
        const other = await startedAs(words, 'other', 'bridged');

        // Then - the NAT machines started behind the Mac and dev on the Wi-Fi; only the second bridged one is crowded
        expect([[bench, dev, lab, other], where, technology.where('other')]).toStrictEqual([
            ['0', '0', '0', '2 machine.crowded'],
            ['en0', 'behind'],
            '',
        ]);
    });
});
