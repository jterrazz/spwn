import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hostKey, Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import type { Program } from '../../../composition.ts';
import { unpinned, unreached } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { fingerprint, Keyed, unkeyed } from '../../../internal/infrastructure/own/lockdown.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { built } from '../__setup__/guest.ts';
import { code, owned, pinned } from '../__setup__/owned.ts';
import {
    deviceLine,
    dialing,
    guestHomes,
    KeyedGuest,
    keyless,
    lined,
    started,
} from './__setup__/keyed.ts';
import type { Dialing } from './__setup__/keyed.ts';

const context = background();

// value: the print OpenSSH's `ssh-keygen -lf` writes of the host key pinned, read on a Linux bench.
const sshPrint = 'SHA256:os3JQj8ET+cPmlk6Ip3o8h9Pct7TFHgPmR11HFff6KQ';

const order: Order = {
    ephemeral: false,
    image: 'base',
    id: 'dev',
    mounts: [],
    name: 'dev',
    size: { cpus: 0, disk: 0, memory: 0 },
};

// value: whether the key login is proved at an address of the proofs under the pin, over that dial or none.
async function proving(reach?: Dialing['reach']): Promise<string> {
    const keyed = new Keyed({ own: lined(''), ...(reach === undefined ? {} : { reach }) });
    return await keyed
        .prove(context, '192.168.64.5', pinned)
        .then(() => 'proved')
        .catch(() => 'refused');
}

describe('keyed', () => {
    test('testThePrintOfAPinnedHostKeyIsTheOneSshWrites', () => {
        // Given - the host key pinned, and lines that pin no host key
        const unpinnedLines = [
            '',
            'ssh-rsa AAAA',
            `${pinned} root@mac`,
            `ecdsa-sha2-nistp256 ${'A'.repeat(68)}`,
        ];

        // When - each is printed
        const refused = unpinnedLines.map((line) => {
            try {
                return fingerprint(line);
            } catch {
                return 'refused';
            }
        });

        // Then - the pin's print is the one ssh writes; every other is refused
        expect([fingerprint(pinned), refused]).toStrictEqual([
            sshPrint,
            unpinnedLines.map(() => 'refused'),
        ]);
    });

    test('testTheDeviceKeyIsPutInForAdminAsOneWordTheShellNeverReads', async () => {
        // Given - this Mac's device key, its comment after it
        const [answered, line] = deviceLine();

        // When - its steps are named for each system, then for lines that are no P-256 key, and with no key at all
        const named = [];
        for (const [system, home] of Object.entries(guestHomes)) {
            const steps = await new Keyed({ own: lined(answered) }).install(context, system);
            const shell =
                steps.find((step) => step.command.program === '/bin/sh')?.command.args ?? [];
            const others = steps
                .filter((step) => step.command.program !== '/bin/sh')
                .map((step) => step.command.args?.at(-1));
            named.push([
                shell.length,
                shell[0],
                shell[2],
                shell[3] === line,
                (shell[1] ?? '').includes(line),
                (shell[1] ?? '').endsWith(`> /${home}/.ssh/authorized_keys`),
                others.every((last) => last === `/${home}/.ssh`),
            ]);
        }
        const bad = [];
        for (const one of ["ecdsa-sha2-nistp256 AAAA'; touch /pwned; '", 'ssh-ed25519 AAAA', '']) {
            bad.push(
                await new Keyed({ own: lined(one) })
                    .install(context, 'linux')
                    .then(() => 'put in')
                    .catch((error: unknown) => (error === unkeyed ? 'unkeyed' : 'refused')),
            );
        }
        const none = [
            await new Keyed({ own: keyless })
                .install(context, 'linux')
                .catch(
                    (error: unknown) =>
                        (error instanceof Error && error.cause === unkeyed) || error === unkeyed,
                ),
            await new Keyed({})
                .install(context, 'linux')
                .catch((error: unknown) => error === unkeyed),
        ];

        // Then - the line is the shell's first parameter alone, into admin's home; a bad line refused; none unkeyed
        expect([named, bad, none]).toStrictEqual([
            Object.keys(guestHomes).map(() => [4, '-c', 'sh', true, false, true, true]),
            ['refused', 'refused', 'refused'],
            [true, true],
        ]);
    });

    test('testTheKeyLoginDialsUnderThePinAndMustAnswer', async () => {
        // Given - the print the pin has
        const want = fingerprint(pinned);

        // When - the login is proved over a dial that answers 0, one that answers 1, one refused, and no dial
        const once = dialing();
        const proved = await proving(once.reach);
        const failing = await proving(dialing(1).reach);
        const refused = await proving(
            dialing(0, new Error('the guest answered with another host key')).reach,
        );
        const undialed = await proving();

        // Then - one dial under the pin and one command prove it; every other is refused
        expect([proved, once.dialed, once.ran.length, failing, refused, undialed]).toStrictEqual([
            'proved',
            [`192.168.64.5 ${want}`],
            1,
            'refused',
            'refused',
            'refused',
        ]);
    });

    test('testAMachineIsDialedAtItsAddressUnderThePinItsRecordHolds', async () => {
        // Given - a machine made, never pinned, over a dial of the proofs
        const technology = new Technology({ disk: 20, name: 'base' }).leases(
            'dev',
            'behind',
            '192.168.64.7',
        );
        const host = owned(technology, inProcess());
        const d = dialing();
        host.reach = d.reach;
        await host.create(context, order);
        const before = [await host.pinned(context, 'dev'), await host.pinned(context, 'nobody')];

        // When - its record pins a key, it is dialed stopped, then started and dialed
        await host.book.amend(context, 'dev', (kept) =>
            written({
                ...(kept ?? { id: 'dev', image: '', made: '', name: 'dev', system: '' }),
                host_key: pinned,
            }),
        );
        const want = fingerprint(pinned);
        const print = await host.pinned(context, 'dev');
        const stopped = await code(host.dial(context, 'dev', want));
        const dialedStopped = [...d.dialed];
        await host.start(context, 'dev');
        await host.dial(context, 'dev', want);

        // Then - no print before a pin, its print after; a stopped machine dialed nowhere; a running one at its lease
        expect([before, print, stopped === '', dialedStopped, d.dialed]).toStrictEqual([
            ['', ''],
            want,
            false,
            [],
            [`192.168.64.7 ${want}`],
        ]);
    });

    test('testAMachineNeverLockedDownIsPinnedAtItsFirstBootOverTheHypervisorsChannel', async () => {
        // Given - a machine made, over a dial of the proofs
        const technology = new Technology({ disk: 20, name: 'base' }).leases(
            'dev',
            'behind',
            '192.168.64.7',
        );
        const host = owned(technology, inProcess());
        const d = dialing();
        host.reach = d.reach;
        await host.create(context, order);

        // When - it boots, then boots again printing another key, no key, and its key with a failed status
        await host.start(context, 'dev');
        const want = fingerprint(hostKey);
        const first = [
            await host.pinned(context, 'dev'),
            technology.asked().includes('exec dev'),
            [...d.dialed],
        ];
        const later = [];
        for (const printed of [
            {
                exit: 0,
                output: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN\n',
            },
            { exit: 0, output: '' },
            { exit: 1, output: hostKey },
        ]) {
            await host.stop(context, 'dev');
            technology.answers('/bin/cat', printed);
            const said = await code(host.start(context, 'dev'));
            const fleet = await host.machines(context);
            later.push([said, fleet.map((one) => one.state), await host.pinned(context, 'dev')]);
        }

        // Then - pinned at the first boot over the channel, nothing dialed; each later boot unpinned, stopped, pin kept
        expect([first, later]).toStrictEqual([
            [want, true, []],
            [0, 1, 2].map(() => [unpinned.code, ['stopped'], want]),
        ]);
    });

    test('testAStartKeepsTheProgramThisBuildShipsForTheMachinesSystem', async () => {
        // Given - this Mac's device key
        const [answered] = deviceLine();

        // When - a machine of each system is started, with a program shipped for its system or none
        const got = [];
        for (const system of ['linux', 'macos']) {
            for (const ships of [true, false]) {
                const programs = new Map<string, Program>(
                    ships ? [[system, { bytes: built('0.2.0'), version: '0.2.0' }]] : [],
                );
                const start = await started(system, new KeyedGuest(), lined(answered), programs);
                got.push([system, ships, start.refused, start.running, start.program]);
            }
        }

        // Then - each runs, holding the program shipped, else the one it had
        expect(got).toStrictEqual([
            ['linux', true, '', true, 'spwn-next 0.2.0\n'],
            ['linux', false, '', true, 'spwn-next 0.1.0\n'],
            ['macos', true, '', true, 'spwn-next 0.2.0\n'],
            ['macos', false, '', true, 'spwn-next 0.1.0\n'],
        ]);
    });

    test('testAStartThatCannotReachTheGuestStopsItAndSaysWhy', async () => {
        // Given - a program shipped for Linux
        const [answered] = deviceLine();
        const programs = new Map<string, Program>([
            ['linux', { bytes: built('0.2.0'), version: '0.2.0' }],
        ]);

        // When - a guest that refuses the key's folder, and a Mac with no device key, are started
        const got = [];
        for (const [inside, device] of [
            [new KeyedGuest('/bin/chmod'), lined(answered)],
            [new KeyedGuest(), keyless],
        ] as const) {
            const start = await started('linux', inside, device, programs);
            got.push([
                start.refused.startsWith(unreached.code),
                start.refused.includes('stopped'),
                start.running,
                start.dialed,
                start.program,
            ]);
        }

        // Then - each unreached, saying it was stopped; the first never dialed, the second dialed once; the program kept
        expect(got).toStrictEqual([
            [true, true, false, 0, 'spwn-next 0.1.0\n'],
            [true, true, false, 1, 'spwn-next 0.1.0\n'],
        ]);
    });

    test('testTheHostKeyIsReadOnceTheGuestsAgentAnswers', async () => {
        // Given - a guest whose agent answers only at its fourth ask
        const [answered] = deviceLine();
        const inside = new KeyedGuest();
        inside.booting = 3;

        // When - it is started
        const start = await started('linux', inside, lined(answered), new Map());

        // Then - it is pinned and runs
        expect([start.refused, start.running]).toStrictEqual(['', true]);
    });

    // invariant: a start waits for the guest's sshd within its boot, never one dial (plan amendment 108 (d)): a dial
    // the guest refuses because its sshd does not listen yet is made again, each wait twice the one before; any other
    // failure of the dial, a key it does not let in above all, is not dialed again.
    test('a start dials the guest again while its sshd refuses the connection, within its boot', async () => {
        // Given - a program shipped for Linux, and a guest whose sshd refuses its first two connections
        const [answered] = deviceLine();
        const programs = new Map<string, Program>([
            ['linux', { bytes: built('0.2.0'), version: '0.2.0' }],
        ]);

        const inside = new KeyedGuest();
        inside.listening = 2;

        // When - it is started
        const start = await started('linux', inside, lined(answered), programs);

        // Then - it was dialed three times, runs, and holds the program this build ships
        expect([start.refused, start.running, start.dialed, start.program]).toStrictEqual([
            '',
            true,
            3,
            'spwn-next 0.2.0\n',
        ]);
    });
});
