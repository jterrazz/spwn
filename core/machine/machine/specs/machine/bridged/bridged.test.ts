import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { hostKey, Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own } from '../../../composition.ts';
import type { Shell } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { built, Guest, shippedOf } from '../__setup__/guest.ts';
import { deviceLine, lined } from '../__setup__/keyed.ts';
import { made, sudoer } from '../__setup__/owned.ts';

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
    readonly listed: string;
    readonly told: readonly [number, string, string];
};

// value: a Mac whose image `base` runs macOS and declares a lockdown, whose guest dev holds this build's program and
// powers off when its shutdown runs, over the hypervisor's own sequence on a technology held in memory, opened once as
// the engine opens it: its neighbour tables the ones given, the first read at its boot onto the network, a dial on the
// network answered only at the fresh address once its sshd listens after the refusals given, or refused there by the
// failure given, and the window a start onto the network waits within; dev is made, started, then listed.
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
    const hypervisor = fake(technology);
    const dialed: string[] = [];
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
    await words.told(context, ['machines', 'create', 'dev', '--image', 'base']);
    const told = await words.told(context, ['machines', 'start', 'dev']);
    const [, listed] = await words.told(context, ['machines', 'list']);
    return { dialed, listed, told: [told[0], told[1], told[2]] };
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
            listed.includes('"state":"stopped"'),
            dialed,
        ]).toStrictEqual([1, true, true, true, true, [behind]]);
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
});
