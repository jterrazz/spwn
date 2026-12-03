import { generateKeyPairSync } from 'node:crypto';

import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Ran } from '../../../../hypervisor/contract/hypervisor.ts';
import { sequenced } from '../../../../hypervisor/specs/hypervisor/__setup__/sequenced.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
import { own } from '../../../composition.ts';
import type { Program, Shell } from '../../../composition.ts';
import { unpinned, unreached } from '../../../contract/modes.ts';
import { programPath } from '../../../internal/domain/program.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { fingerprint, Keyed, unkeyed } from '../../../internal/infrastructure/own/lockdown.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { built, Guest } from '../__setup__/guest.ts';
import { code, made, owned, pinned, sudoer } from '../__setup__/owned.ts';

const context = background();

// value: the public line a device key of the proofs answers, as a Secure Enclave's P-256 key is written, its comment
// after it, and the line without it.
function deviceLine(): readonly [answered: string, line: string] {
    const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' });
    const point = Buffer.concat([
        Buffer.from([4]),
        Buffer.from(jwk.x ?? '', 'base64url'),
        Buffer.from(jwk.y ?? '', 'base64url'),
    ]);
    const blob = Buffer.concat(
        [Buffer.from('ecdsa-sha2-nistp256'), Buffer.from('nistp256'), point].flatMap((field) => {
            const size = Buffer.alloc(4);
            size.writeUInt32BE(field.length);
            return [size, field];
        }),
    );
    const line = `ecdsa-sha2-nistp256 ${blob.toString('base64')}`;
    return [`${line} mac-1`, line];
}

// value: the print OpenSSH's `ssh-keygen -lf` writes of the host key pinned, read on a Linux bench.
const sshPrint = 'SHA256:os3JQj8ET+cPmlk6Ip3o8h9Pct7TFHgPmR11HFff6KQ';

// value: a dial of the proofs: each address and print it was handed, and a shell that runs what it is told, answering
// the exit it is given, or a dial refused with the error it is given.
function dialing(exit = 0, refused?: Error) {
    const dialed: string[] = [];
    const ran: (readonly string[])[] = [];
    const shell: Shell = {
        close: async () => {
            await Promise.resolve();
        },
        run: async (_context, words) => {
            ran.push(words);
            return await Promise.resolve({ errors: '', exit, output: new Uint8Array() });
        },
    };
    const reach = async (_context: Context, address: string, print: string): Promise<Shell> => {
        dialed.push(`${address} ${print}`);
        if (refused !== undefined) {
            throw refused;
        }
        return await Promise.resolve(shell);
    };
    return { dialed, ran, reach };
}

function lined(line: string): (context: Context) => Promise<string> {
    return async () => await Promise.resolve(line);
}

async function keyless(): Promise<string> {
    return await Promise.reject(new Error('device.no-key'));
}

// value: the home of the user `admin` inside a guest of each system, from the root of the guest's own disk: never a
// folder of the owner's machine.
const guestHomes: Readonly<Record<string, string>> = { linux: 'home/admin', macos: 'Users/admin' };

const order: Order = {
    ephemeral: false,
    image: 'base',
    mounts: [],
    name: 'dev',
    size: { cpus: 0, disk: 0, memory: 0 },
};

// value: a guest of the proofs as the hypervisor's channel reaches it: it prints the fake's host key once its agent
// answers, after booting refusals, runs each step root is handed, keeping the one line each `authorized_keys` is
// written, by its path, and answers exit 1 to the program it refuses and to any it does not know. Its sshd lets in
// only a key its user's `authorized_keys` holds.
class KeyedGuest {
    booting = 0;
    readonly refuses: string;
    readonly #trusted = new Map<string, string>();

    constructor(refuses = '') {
        this.refuses = refuses;
    }

    async inside(_name: string, command: readonly string[]): Promise<Ran> {
        if (command[0] === '/bin/cat' && this.booting > 0) {
            this.booting -= 1;
            throw new Error('the guest agent does not answer yet');
        }
        if (command[0] === '/bin/cat') {
            return await Promise.resolve({ exit: 0, output: `${hostKey} root@guest\n` });
        }
        if (command.length < 2 || command[0] !== 'as-root' || command[1] === this.refuses) {
            return { exit: 1, output: '' };
        }
        if (command[1] === '/bin/sh' && command.length === 6) {
            const script = command[3] ?? '';
            this.#trusted.set(script.slice(script.indexOf('> ') + 2), command[5] ?? '');
            return { exit: 0, output: '' };
        }
        const known = ['/bin/mkdir', '/bin/chown', '/usr/sbin/chown', '/bin/chmod'];
        return { exit: known.includes(command[1] ?? '') ? 0 : 1, output: '' };
    }

    lets(home: string, key: string): boolean {
        return key !== '' && this.#trusted.get(`/${home}/.ssh/authorized_keys`) === key;
    }
}

// value: a start of the proofs: a fleet of the engine's own over a guest of that system that holds the program 0.1.0,
// with this Mac's device key or none, the port of root of the proofs, and an sshd that lets in only the key its user
// `admin` trusts, under the pin; what the start refused, the guest's program, whether it runs, and how often it was
// dialed.
async function started(
    system: string,
    inside: KeyedGuest,
    device: (context: Context) => Promise<string>,
    programs: ReadonlyMap<string, Program>,
): Promise<{ dialed: number; program: string | undefined; refused: string; running: boolean }> {
    const print = fingerprint(hostKey);
    const technology = new Technology({ disk: 300, name: 'base' }).leases(
        'dev',
        'behind',
        '192.168.64.7',
    );
    if (system === 'macos') {
        technology.mac('base');
    }
    technology.inside = async (name, command) => await inside.inside(name, command);
    const guest = new Guest(print).lay(programPath, built('0.1.0'));
    const line = await device(context).catch(() => '');
    const key = line.split(' ').slice(0, 2).join(' ');
    let dialed = 0;
    const fleet = own({
        clock: () => made,
        key: device,
        open: async () => await Promise.resolve(sequenced(technology)),
        programs,
        reach: async (_context, _address, asked) => {
            dialed += 1;
            if (asked !== guest.print) {
                throw new Error('the guest answered with another host key');
            }
            if (!inside.lets(guestHomes[system] ?? '', key)) {
                throw new Error('admin@192.168.64.7: Permission denied (publickey)');
            }
            return await Promise.resolve(guest);
        },
        root: sudoer,
        shelf: inProcess(),
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    await words.told(context, ['machines', 'create', 'dev', '--image', order.image]);
    const [, , refused] = await words.told(context, ['machines', 'start', 'dev']);
    const [, listed] = await words.told(context, ['machines', 'list']);
    return {
        dialed,
        program: guest.files()[programPath],
        refused,
        running: listed.includes('"state":"running"'),
    };
}

describe('keyed', () => {
    test('testThePrintOfAPinnedHostKeyIsTheOneSshWrites', () => {
        // Given - the host key pinned, and lines that pin no host key
        const unpinnedLines = ['', 'ssh-rsa AAAA', `${pinned} root@mac`, `ecdsa-sha2-nistp256 ${'A'.repeat(68)}`];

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
            const shell = steps.find((step) => step.command.program === '/bin/sh')?.command.args ?? [];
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
                .catch((error: unknown) => (error instanceof Error && error.cause === unkeyed) || error === unkeyed),
            await new Keyed({})
                .install(context, 'linux')
                .catch((error: unknown) => error === unkeyed),
        ];

        // Then - the line is the shell's first parameter alone, into the home of admin of that system; each bad line
        // is refused as no P-256 key; no key is unkeyed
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
        const proving = async (reach?: ReturnType<typeof dialing>['reach']) => {
            const keyed = new Keyed({ own: lined(''), ...(reach === undefined ? {} : { reach }) });
            return await keyed
                .prove(context, '192.168.64.5', pinned)
                .then(() => 'proved')
                .catch(() => 'refused');
        };
        const once = dialing();
        const proved = await proving(once.reach);
        const failing = await proving(dialing(1).reach);
        const refused = await proving(dialing(0, new Error('the guest answered with another host key')).reach);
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
        const technology = new Technology({ disk: 20, name: 'base' }).leases('dev', 'behind', '192.168.64.7');
        const host = owned(technology, inProcess());
        const d = dialing();
        host.reach = d.reach;
        await host.create(context, order);
        const before = [await host.pinned(context, 'dev'), await host.pinned(context, 'nobody')];

        // When - its record pins a key, it is dialed stopped, then started and dialed
        await host.book.amend(context, 'dev', (kept) =>
            written({ ...(kept ?? { image: '', made: '', name: 'dev', system: '' }), host_key: pinned }),
        );
        const want = fingerprint(pinned);
        const print = await host.pinned(context, 'dev');
        const stopped = await code(host.dial(context, 'dev', want));
        const dialedStopped = [...d.dialed];
        await host.start(context, 'dev');
        await host.dial(context, 'dev', want);

        // Then - no print before a pin, the pin's print after; a machine that does not run is dialed nowhere; a
        // running one at its lease behind the Mac under the pin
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
        const technology = new Technology({ disk: 20, name: 'base' }).leases('dev', 'behind', '192.168.64.7');
        const host = owned(technology, inProcess());
        const d = dialing();
        host.reach = d.reach;
        await host.create(context, order);

        // When - it boots, then boots again printing another key, no key, and its key with a failed status
        await host.start(context, 'dev');
        const want = fingerprint(hostKey);
        const first = [await host.pinned(context, 'dev'), technology.asked().includes('exec dev'), [...d.dialed]];
        const later = [];
        for (const printed of [
            { exit: 0, output: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN\n' },
            { exit: 0, output: '' },
            { exit: 1, output: hostKey },
        ]) {
            await host.stop(context, 'dev');
            technology.answers('/bin/cat', printed);
            const said = await code(host.start(context, 'dev'));
            const fleet = await host.machines(context);
            later.push([said, fleet.map((one) => one.state), await host.pinned(context, 'dev')]);
        }

        // Then - pinned at the first boot over the channel, nothing dialed; each later boot unpinned, stopped, the
        // pin kept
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
});
