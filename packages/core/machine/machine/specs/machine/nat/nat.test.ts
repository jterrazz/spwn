import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { deviceLine, lined } from '../../../__tests__/machine/keyed.ts';
import { another, made, sudoer } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import type { Shell } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

// value: where the guest is behind the Mac, and where it answers on the network once booted there.
const behind = '192.168.64.5';
const fresh = '192.168.1.7';

// value: the shell a dial behind the Mac gets while its lockdown runs, whose every command answers 0: the lockdown's
// login by this Mac's key.
const login: Shell = {
    close: async () => {
        await Promise.resolve();
    },
    run: async () => await Promise.resolve({ errors: '', exit: 0, output: new Uint8Array() }),
};

type Started = {
    readonly dialed: readonly string[];
    readonly record: string;
    readonly technology: Technology;
    readonly told: readonly [number, string, string];
};

// value: a Mac whose image `base` runs macOS and declares a lockdown and whose image `plain` declares none, over the
// hypervisor's own sequence on a technology held in memory: dev answers behind the Mac at once and on the network at
// its fresh address. The machine is made by the words given, or, with none, its record is laid as a release before
// the network was asked wrote it, with no network; it is then started. Each print of its host key is the next of those
// given, the last one kept. The record is the memory's after the start.
async function started(
    create: readonly string[] | undefined,
    printed: readonly string[] = [hostKey],
): Promise<Started> {
    const technology = new Technology({ disk: 300, name: 'base' })
        .mac('base')
        .leases('dev', 'behind', behind);
    if (create === undefined) {
        await technology.create(context, 'dev', 'base');
    }
    technology.near.lay('dev', [], [{ address: fresh, expires: 1200 }]);
    const prints = [...printed];
    technology.inside = async (_name, command) => {
        if (!command.includes('/bin/cat')) {
            return await Promise.resolve({ exit: 0, output: '' });
        }
        const key = prints.length > 1 ? prints.shift() : prints[0];
        return await Promise.resolve({ exit: 0, output: `${key ?? ''} root@guest\n` });
    };
    const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.2.0'));
    const hypervisor = fake(technology);
    const dialed: string[] = [];
    let locking = true;
    const [device] = deviceLine();
    const shelf: Process = inProcess();
    if (create === undefined) {
        shelf.plant(
            store.name,
            'dev',
            written({
                id: 'dev',
                image: 'base',
                made: '2026-11-30T09:00:00Z',
                name: 'dev',
                system: 'macos',
            }),
        );
    }
    const fleet = own({
        clock: () => made,
        key: lined(device),
        locks: async (_context: Context, image: string) => await Promise.resolve(image === 'base'),
        open: async () => await Promise.resolve(hypervisor),
        programs: new Map([['macos', shippedOf('0.2.0')]]),
        reach: async (_context, address) => {
            dialed.push(address);
            if (address === behind && locking) {
                locking = false;
                return await Promise.resolve(login);
            }
            if (address !== behind && address !== fresh) {
                throw new Error(`dial tcp ${address}:22: i/o timeout`);
            }
            return await Promise.resolve(guest);
        },
        root: sudoer,
        shelf,
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    if (create !== undefined) {
        await words.told(context, ['machines', 'create', 'dev', '--image', 'base', ...create]);
    }
    const told = await words.told(context, ['machines', 'start', 'dev']);
    const [kept] = await shelf.get(context, store.name, 'dev');
    const record = new TextDecoder().decode(kept);
    return { dialed, record, technology, told: [told[0], told[1], told[2]] };
}

describe('nat', () => {
    test('a macOS machine asked nat is locked down behind the Mac, kept there, never booted onto the network, and dialed behind the Mac', async () => {
        // Given - a Mac whose image base declares a lockdown

        // When - dev is made with --network nat, then started
        const { dialed, record, technology, told } = await started(['--network', 'nat']);

        // Then - it runs behind the Mac, locked there and dialed there; never onto the network; its record says nat
        expect([
            told,
            technology.asked().filter((one) => one.startsWith('onto ')),
            technology.where('dev'),
            dialed,
            record.includes('"network":"nat"'),
        ]).toStrictEqual([
            [0, '{"id":"dev","name":"dev","state":"running"}\n', ''],
            [],
            'behind',
            [behind, behind],
            true,
        ]);
    });

    test('the address of a machine whose record says nat is asked behind the Mac alone', async () => {
        // Given - dev made nat, then started
        const { technology } = await started(['--network', 'nat']);

        // Then - no ask of its address looked on the network
        expect(
            technology.asked().filter((one) => one.startsWith('address dev bridged')),
        ).toStrictEqual([]);
    });

    test('a NAT machine that prints another host key once locked down than the one its lockdown pinned is stopped machine.unpinned', async () => {
        // Given - a guest that prints its host key to its lockdown, then another one

        // When - dev is made nat, then started
        const { technology, told } = await started(['--network', 'nat'], [hostKey, another]);

        // Then - it is refused unpinned, and stopped behind the Mac
        expect([
            told[0],
            told[2].startsWith('machine.unpinned: '),
            technology.where('dev'),
        ]).toStrictEqual([2, true, '']);
    });

    test('a machine made with no network asked is nat, as the words of machines create say', async () => {
        // Given - a Mac whose image base declares a lockdown

        // When - dev is made with no --network, then started
        const { record, technology, told } = await started([]);

        // Then - it runs behind the Mac, and its record says nat
        expect([
            told[0],
            technology.where('dev'),
            record.includes('"network":"nat"'),
        ]).toStrictEqual([0, 'behind', true]);
    });

    test('a machine whose record says no network, as every machine made before it was asked, is started bridged', async () => {
        // Given - the record of dev as an earlier release wrote it, with no network

        // When - dev is started
        const { dialed, record, technology, told } = await started(undefined);

        // Then - it was locked behind the Mac, then booted onto the network and dialed at its fresh address
        expect([
            told[0],
            technology.where('dev'),
            dialed,
            record.includes('network'),
        ]).toStrictEqual([0, 'en0', [behind, fresh], false]);
    });

    test.each([
        [
            'a word that is no network',
            ['--image', 'base', '--network', 'wifi'],
            'machine.bad-network: wifi',
        ],
        [
            'bridged for an image not locked down',
            ['--image', 'plain', '--network', 'bridged'],
            'machine.bad-network: bridged: plain is not locked down before it reaches the network, so it only runs behind this Mac',
        ],
    ])('%s is refused machine.bad-network, and nothing is made', async (_, asked, says) => {
        // Given - a Mac whose image base declares a lockdown and whose image plain declares none
        const technology = new Technology(
            { disk: 300, name: 'base' },
            { disk: 50, name: 'plain' },
        ).mac('base');
        const shelf: Process = inProcess();
        const fleet = own({
            clock: () => made,
            locks: async (_context: Context, image: string) =>
                await Promise.resolve(image === 'base'),
            open: async () => await Promise.resolve(fake(technology)),
            root: sudoer,
            shelf,
        });
        const words = new Words({ calls: fleet.calls, name: 'spwn' });

        // When - lab is asked with that network
        const told = await words.told(context, ['machines', 'create', 'lab', ...asked]);

        // Then - refused, exit 2, and no guest nor record was made
        const [, recorded] = await shelf.get(context, store.name, 'lab');
        expect([
            told[0],
            told[2].trim(),
            technology.asked().filter((one) => one.startsWith('create ')),
            recorded,
        ]).toStrictEqual([2, says, [], false]);
    });
});
