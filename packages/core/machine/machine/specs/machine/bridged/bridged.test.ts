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
import type { OwnFleet, Shell } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';

const context = background();

// value: where the guest is behind the Mac, where it stood on the network before this boot, and where it answers on
// the network once this boot reached it.
const behind = '192.168.64.5';
const stale = '192.168.1.1';
const fresh = '192.168.1.7';

// value: a dial that answers nothing, as one to an address no guest answers at.
function timedOut(address: string): Error {
    return new Error(`dial tcp ${address}:22: i/o timeout`);
}

// value: the shell a dial behind the Mac gets, whose every command answers 0: the lockdown's login by this Mac's key.
const login: Shell = {
    close: async () => {
        await Promise.resolve();
    },
    run: async () => await Promise.resolve({ errors: '', exit: 0, output: new Uint8Array() }),
};

type Bridged = {
    readonly dialed: string[];
    readonly fleet: OwnFleet;
    readonly listed: string;
    readonly probed: number[];
    readonly reopen: () => void;
    readonly technology: Technology;
    readonly told: readonly [number, string, string];
    readonly words: Words;
};

// value: a Mac whose image `base` runs macOS and declares a lockdown, whose guest dev holds this build's program and
// powers off when its shutdown runs, over the hypervisor's own sequence on a technology held in memory, opened once as
// the engine opens it: its neighbour tables the ones given, the first read at its boot onto the network, a dial on the
// network answered only at the fresh address once its sshd listens after the refusals given, or refused there by the
// failure given, and the window a start onto the network waits within; dev is made bridged, started, then listed.
// Each dial says how many probes the technology was asked before it.
async function started(
    tables: readonly (readonly { address: string; expires: number }[])[],
    given: { readonly failure?: Error; readonly refusals?: number; readonly reached?: number } = {},
): Promise<Bridged> {
    const technology = new Technology({ disk: 300, name: 'base' })
        .mac('base')
        .leases('dev', 'behind', behind);
    technology.near.lay('dev', ...tables);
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
    let hypervisor = fake(technology);
    const dialed: string[] = [];
    const probed: number[] = [];
    let refusals = given.refusals ?? 0;
    const [device] = deviceLine();
    const fleet = own({
        clock: () => made,
        key: lined(device),
        locks: async (_context: Context, image: string) => await Promise.resolve(image === 'base'),
        open: async () => await Promise.resolve(hypervisor),
        programs: new Map([['macos', shippedOf('0.2.0')]]),
        reach: async (_context, address) => {
            dialed.push(address);
            probed.push(technology.asked().filter((one) => one.startsWith('probe ')).length);
            if (address === behind) {
                return await Promise.resolve(login);
            }
            if (address !== fresh) {
                throw timedOut(address);
            }
            if (given.failure !== undefined) {
                throw given.failure;
            }
            if (refusals > 0) {
                refusals -= 1;
                throw timedOut(address);
            }
            return await Promise.resolve(guest);
        },
        ...(given.reached === undefined ? {} : { reached: given.reached }),
        root: sudoer,
        shelf: inProcess(),
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    await words.told(context, [
        'machines',
        'create',
        'dev',
        '--image',
        'base',
        '--network',
        'bridged',
    ]);
    const told = await words.told(context, ['machines', 'start', 'dev']);
    const [, listed] = await words.told(context, ['machines', 'list']);
    const reopen = (): void => {
        hypervisor = fake(technology);
    };
    return {
        dialed,
        fleet,
        listed,
        probed,
        reopen,
        technology,
        told: [told[0], told[1], told[2]],
        words,
    };
}

// value: what a later dial of dev says: `dialed`, or the failure's words.
async function dialedLater(fleet: OwnFleet): Promise<string> {
    return await fleet.guests
        .dial(context, 'dev', fingerprint(hostKey))
        .then(() => 'dialed')
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
}

// value: the entry the guest's last boot onto the network left, expired, as the mini's table held it on 2026-12-07.
const left = { address: stale, expires: 0 };

describe('bridged', () => {
    test('a machine booted onto the network with a stale entry of its own address present is dialed only once its fresh entry arrives, late, and starts', async () => {
        // Given - a table holding the entry the last boot left, at the boot and twice after, then the fresh one too
        const tables = [[left], [left], [left], [left, { address: fresh, expires: 1200 }]];

        // When - dev is started
        const { dialed, listed, told } = await started(tables);

        // Then - it runs; dialed behind the Mac by its lockdown, then at its fresh address alone, never the stale one
        expect([told, listed.includes('"state":"running"'), dialed]).toStrictEqual([
            [0, '{"id":"dev","name":"dev","state":"running"}\n', ''],
            true,
            [behind, fresh],
        ]);
    });

    test('a machine whose fresh address answers no dial at first is dialed again within the window after its boot, and starts', async () => {
        // Given - a fresh entry at once, and a guest whose ssh answers no dial for the first two
        const tables = [[left], [left, { address: fresh, expires: 1200 }]];

        // When - dev is started
        const { dialed, told } = await started(tables, { refusals: 2 });

        // Then - it started, its fresh address dialed three times
        expect([told[0], dialed]).toStrictEqual([0, [behind, fresh, fresh, fresh]]);
    });

    test('a machine whose fresh address never arrives within the window is stopped machine.unreached, in words that name what was waited for', async () => {
        // Given - a table that only ever holds the entry the last boot left, and a window of 1.5 s
        const tables = [[left]];

        // When - dev is started
        const { dialed, listed, told } = await started(tables, { reached: 1500 });

        // Then - unreached, saying what it waited 1.5 s for, and stopped; never dialed on the network
        expect([
            told[0],
            told[2].startsWith('machine.unreached: '),
            told[2].includes(
                'waited 1.5 s after its boot onto the network for an address of its own newer than the boot, and for its ssh to answer there',
            ),
            told[2].includes(
                'no lease nor neighbour entry of its hardware address newer than its boot was seen',
            ),
            told[2].includes('the Local Network permission of the app that runs Spwn may be off'),
            listed.includes('"state":"stopped"'),
            dialed,
        ]).toStrictEqual([1, true, true, true, true, true, [behind]]);
    });

    test('a machine seen only at a link-local address after its boot is stopped machine.unreached, in words that name it self-assigned, never dialed there', async () => {
        // Given - a table that holds, after the boot, only the address the guest gave itself, and a window of 1.5 s
        const tables = [[left], [left, { address: '169.254.6.195', expires: 1200 }]];

        // When - dev is started
        const { dialed, listed, told } = await started(tables, { reached: 1500 });

        // Then - unreached, naming the self-assigned address after the wait, and stopped; never dialed on the network
        expect([
            told[0],
            told[2].startsWith('machine.unreached: '),
            told[2].includes('waited 1.5 s after its boot onto the network'),
            told[2].includes('hypervisor.self-assigned: dev at 169.254.6.195'),
            listed.includes('"state":"stopped"'),
            dialed,
        ]).toStrictEqual([1, true, true, true, true, [behind]]);
    });

    test('a second machine started onto the Wi-Fi while one runs bridged there is refused machine.crowded, and nothing of it boots', async () => {
        // Given - dev runs bridged onto en0, which is the Mac's Wi-Fi, and a second machine of the same image
        const tables = [[left], [left, { address: fresh, expires: 1200 }]];
        const { technology, words } = await started(tables);
        technology.near.wifi.add('en0');
        await words.told(context, [
            'machines',
            'create',
            'bench',
            '--image',
            'base',
            '--network',
            'bridged',
        ]);
        const before = technology.asked().length;

        // When - bench is started
        const told = await words.told(context, ['machines', 'start', 'bench']);

        // Then - refused, naming dev and en0; nothing booted, dev still bridged
        expect([
            told[0],
            told[2].startsWith('machine.crowded: '),
            told[2].includes('dev already runs bridged onto en0'),
            technology
                .asked()
                .slice(before)
                .filter((one) => / bench/u.test(one) && !one.startsWith('exec ')),
            technology.where('bench'),
            technology.where('dev'),
        ]).toStrictEqual([2, true, true, [], '', 'en0']);
    });

    test('a machine whose fresh address never answers a dial within the window is stopped machine.unreached, saying the last dial', async () => {
        // Given - a fresh entry at once, a guest whose ssh never answers, and a window of 1.5 s
        const tables = [[left], [left, { address: fresh, expires: 1200 }]];

        // When - dev is started
        const { dialed, told } = await started(tables, { reached: 1500, refusals: 1000 });

        // Then - unreached, its words naming the wait and the last dial, at the fresh address alone
        expect([
            told[0],
            told[2].includes('waited 1.5 s after its boot onto the network'),
            told[2].includes(`dial tcp ${fresh}:22: i/o timeout`),
            dialed.filter((one) => one !== fresh),
            dialed.length > 2,
        ]).toStrictEqual([1, true, true, [behind], true]);
    });

    test('a fresh address answered by a host key other than the one pinned ends the start at once, never dialed again within the window', async () => {
        // Given - a fresh entry at once, a dial there answered by another host key, and the whole 90 s window
        const tables = [[left], [left, { address: fresh, expires: 1200 }]];
        const failure = new Error('the guest answered with another host key');

        // When - dev is started
        const { dialed, listed, told } = await started(tables, { failure });

        // Then - unreached on that answer alone, stopped, the fresh address dialed once
        expect([
            told[0],
            told[2].includes('the guest answered with another host key'),
            told[2].includes('waited'),
            listed.includes('"state":"stopped"'),
            dialed,
        ]).toStrictEqual([1, true, false, true, [behind, fresh]]);
    });

    test('a machine whose own entry stood alive at its boot and is refreshed late at the same address is dialed there only once refreshed, and starts', async () => {
        // Given - its address alive at the boot, read aged once, then answered again
        const tables = [
            [{ address: fresh, expires: 300 }],
            [{ address: fresh, expires: 299 }],
            [{ address: fresh, expires: 1200 }],
        ];

        // When - dev is started
        const { dialed, technology, told } = await started(tables);

        // Then - it started, dialed at that address once, after its refresh: the table read at the boot and twice after
        expect([told[0], dialed, technology.near.reads().length]).toStrictEqual([
            0,
            [behind, fresh],
            3,
        ]);
    });

    test('a machine whose kept address aged out of the table is dialed there later, after one probe of it, under its pinned host key', async () => {
        // Given - dev started at its fresh address, then a table that holds only the entry the last boot left
        const { dialed, fleet, probed, technology } = await started([
            [left],
            [left, { address: fresh, expires: 1200 }],
            [left],
        ]);

        // When - dev is dialed later
        const later = await dialedLater(fleet);

        // Then - dialed at its kept address, once probed on en0 before that dial and never before the start's
        expect([
            later,
            dialed,
            probed,
            technology.asked().filter((one) => one.startsWith('probe ')),
        ]).toStrictEqual(['dialed', [behind, fresh, fresh], [0, 0, 1], [`probe en0 ${fresh}`]]);
    });

    test('a machine started onto the network by an engine that ended is dialed by the engine opened again at the address its boot kept, after one probe of it, once the table lost it', async () => {
        // Given - dev started at its fresh address, the engine opened again, then a table holding the last boot's entry
        const { dialed, fleet, reopen, technology } = await started([
            [left],
            [left, { address: fresh, expires: 1200 }],
            [left],
        ]);
        reopen();

        // When - dev is dialed later
        const later = await dialedLater(fleet);

        // Then - dialed at its kept address after one probe of it, never at its lease behind the Mac
        expect([
            later,
            dialed,
            technology.asked().filter((one) => one.startsWith('probe ')),
        ]).toStrictEqual(['dialed', [behind, fresh, fresh], [`probe en0 ${fresh}`]]);
    });

    test('a machine stopped after its start onto the network is no longer waited for: a dial says no address of it was found', async () => {
        // Given - dev started onto the network, then stopped
        const { fleet, words } = await started([[left], [left, { address: fresh, expires: 1200 }]]);
        const [stop] = await words.told(context, ['machines', 'stop', 'dev', '--yes']);

        // When - dev is dialed
        const later = await dialedLater(fleet);

        // Then - stopped, and no address, never the words of a wait after a boot
        expect([stop, later]).toStrictEqual([0, 'no address of it was found']);
    });

    test('a start onto the network that fails before its boot leaves no window of the last start open: a dial says no address of it was found', async () => {
        // Given - dev started onto the network, powered off by itself, then started again on a table that cannot be read
        const { fleet, technology, words } = await started([
            [left],
            [left, { address: fresh, expires: 1200 }],
        ]);
        technology.halt('dev');
        technology.near.unread('dev');
        const [again] = await words.told(context, ['machines', 'start', 'dev']);

        // When - dev is dialed
        const later = await dialedLater(fleet);

        // Then - the start refused, and no address, never the words of a wait after a boot
        expect([again, later]).toStrictEqual([1, 'no address of it was found']);
    });
});
