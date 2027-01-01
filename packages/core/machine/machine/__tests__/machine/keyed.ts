import { generateKeyPairSync } from 'node:crypto';

import type { Admin } from '../../../../engine/system/contract/root.ts';
import { Program as Words } from '../../../../kernel/command/command.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../kernel/record/process.ts';
import { fake } from '../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Ran } from '../../../hypervisor/contract/hypervisor.ts';
import { own } from '../../composition.ts';
import type { Fleet, Home, Program, Shell } from '../../composition.ts';
import { programPath } from '../../internal/domain/program.ts';
import { writable } from '../../internal/infrastructure/own/full.ts';
import { renewed } from '../../internal/infrastructure/own/hostkeys.ts';
import { sealed, shut, tried } from '../../internal/infrastructure/own/linux.ts';
import { fingerprint } from '../../internal/infrastructure/own/lockdown.ts';
import { flushed } from '../../internal/infrastructure/own/steps.ts';
import { built, Guest } from './guest.ts';
import { made, sudoer } from './owned.ts';

const context = background();

// value: the public line a device key of the proofs answers, as a Secure Enclave's P-256 key is written, its comment
// after it, and the line without it.
export function deviceLine(): readonly [answered: string, line: string] {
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

// value: a dial of the proofs: each address and print it was handed, and a shell that runs what it is told, answering
// the exit it is given, or a dial refused with the error it is given.
export type Dialing = {
    readonly dialed: string[];
    readonly ran: (readonly string[])[];
    readonly reach: (context: Context, address: string, print: string) => Promise<Shell>;
};

export function dialing(exit = 0, refused?: Error): Dialing {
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

export function lined(line: string): (context: Context) => Promise<string> {
    return async () => await Promise.resolve(line);
}

export async function keyless(): Promise<string> {
    return await Promise.reject(new Error('device.no-key'));
}

// value: the home of the user `admin` inside a guest of each system, from the root of the guest's own disk: never a
// folder of the owner's machine.
export const guestHomes: Readonly<Record<string, string>> = {
    linux: 'home/admin',
    macos: 'Users/admin',
};

// value: what a boot asks a guest, as `admin`, before its host key is pinned for the first time: its disk flushed.
const flushes = new Set(
    ['linux', 'macos'].map((system) => {
        const { args = [], program } = flushed(system).command;
        return [program, ...args].join(' ');
    }),
);

// value: the file a step writes the key to.
function written(script: string): string {
    return /> (?<at>\S+);/u.exec(script)?.groups?.at ?? '';
}

// value: a guest of the proofs as the hypervisor's channel reaches it: it prints the fake's host key once its agent
// answers, after booting refusals, runs each step root is handed, keeping the one line each `authorized_keys` is
// written, by its path, and answers exit 1 to the program it refuses and to any it does not know. Its sshd lets in
// only a key its user's `authorized_keys` holds.
export class KeyedGuest {
    booting = 0;
    listening = 0;
    // value: the context its machine is started with, what is asked with it next, the home of this Mac a copy reaches,
    // and what is told each dial of it and each command over that login.
    asked: Context = context;
    next: readonly string[] = [];
    home: Home | undefined;
    // value: whether the public password of its base opens its user `admin`.
    public = false;
    // value: whether its disk has no room left, for a closing as for a program.
    full = false;
    // value: whether the engine starts it by itself, as a machine kept running; and what is told at this Mac.
    kept = false;
    readonly told: string[] = [];
    heard: ((what: string) => void) | undefined;
    readonly refuses: string;
    readonly #trusted = new Map<string, string>();

    constructor(refuses = '') {
        this.refuses = refuses;
    }

    async inside(_name: string, command: readonly string[]): Promise<Ran> {
        if (flushes.has(command.join(' '))) {
            return await Promise.resolve({ exit: 0, output: '' });
        }
        const makes = command[3] === renewed.command.args?.[1] ? 'true' : command[0];
        const said = { '/bin/cat': `${hostKey} root@guest\n`, true: '' }[makes ?? ''];
        if (said === undefined) {
            return await Promise.resolve(this.#root(command));
        }
        if (this.booting > 0) {
            this.booting -= 1;
            throw new Error('the guest agent does not answer yet');
        }
        return await Promise.resolve({ exit: 0, output: said });
    }

    #closing(asked: Admin): Ran {
        if (asked === writable) {
            return { exit: this.full ? 4 : 0, output: '' };
        }
        this.public &&= asked === tried || this.full;
        return { exit: this.public ? 3 : 0, output: '' };
    }

    #root(command: readonly string[]): Ran {
        const line = command.slice(1).join(' ');
        if (command.length < 2 || command[0] !== 'as-root' || command[1] === this.refuses) {
            return { exit: 1, output: '' };
        }
        const asked = [tried, shut, sealed, writable].find(
            ({ command: { args = [], program } }) => line === [program, ...args].join(' '),
        );
        if (asked !== undefined) {
            return this.#closing(asked);
        }
        if (command[1] === '/bin/sh' && command.length === 6) {
            const script = command[3] ?? '';
            this.#trusted.set(written(script), command[5] ?? '');
            return { exit: 0, output: '' };
        }
        const known = ['/bin/mkdir', '/bin/chown', '/usr/sbin/chown', '/bin/chmod'];
        return { exit: known.includes(command[1] ?? '') ? 0 : 1, output: '' };
    }

    lets(home: string, key: string): boolean {
        return key !== '' && this.#trusted.get(`/${home}/.ssh/authorized_keys`) === key;
    }
}

// value: the shell of a guest whose every command is told as it begins.
function overheard(guest: Guest, inside: KeyedGuest): Shell {
    return {
        close: async () => {
            await guest.close();
        },
        run: async (...asked) => {
            inside.heard?.('command');
            if (asked[1].join(' ') === '/usr/bin/true') {
                return { errors: '', exit: 0, output: new Uint8Array() };
            }
            return await guest.run(...asked);
        },
    };
}

// value: a machine made, then started by a person or, kept running, by the engine itself, and what is asked with it
// next: what the start answered and refused, and whether it runs.
async function lived(fleet: Fleet, inside: KeyedGuest) {
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    await words.told(context, ['machines', 'create', 'dev', '--image', 'base']);
    let [answered, refused] = ['', ''];
    if (inside.kept) {
        await fleet.start(inside.asked, 'dev', (note) => {
            inside.told.push(note);
        });
    } else {
        [, answered, refused] = await words.told(inside.asked, ['machines', 'start', 'dev']);
    }
    if (inside.next.length > 0) {
        await words.told(inside.asked, inside.next);
    }
    const [, listed] = await words.told(context, ['machines', 'list']);
    return { answered, refused, running: listed.includes('"state":"running"') };
}

type Start = {
    readonly answered: string;
    readonly dialed: number;
    readonly program: string | undefined;
    readonly refused: string;
    readonly running: boolean;
};

// value: a start of the proofs: a fleet of the engine's own over a guest of that system that holds the program 0.1.0,
// with this Mac's device key or none, the port of root of the proofs, and an sshd that refuses the connection for the
// guest's first `listening` dials, as a socket-activated sshd does before it listens, then lets in only the key its
// user `admin` trusts, under the pin; what the start refused, the guest's program, whether it runs, and how often it
// was dialed.
export async function started(
    system: string,
    inside: KeyedGuest,
    device: (context: Context) => Promise<string>,
    programs: ReadonlyMap<string, Program>,
): Promise<Start> {
    const technology = new Technology({ disk: 300, name: 'base' }).leases(
        'dev',
        'behind',
        '192.168.64.7',
    );
    if (system === 'macos') {
        technology.mac('base');
    }
    technology.inside = async (name, command) => await inside.inside(name, command);
    const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.1.0'));
    guest.refuses = inside.full ? 'cat: write error: No space left on device\n' : '';
    const line = await device(context).catch(() => '');
    const key = line.split(' ').slice(0, 2).join(' ');
    let dialed = 0;
    const { home } = inside;
    const fleet = own({
        clock: () => made,
        key: device,
        knows: async () => await Promise.resolve(true),
        open: async () => await Promise.resolve(fake(technology)),
        programs,
        ...(home && { home: async () => await Promise.resolve(home) }),
        reach: async (_context, _address, asked) => {
            dialed += 1;
            inside.heard?.('dial');
            if (inside.listening > 0) {
                inside.listening -= 1;
                throw Object.assign(new Error('connect ECONNREFUSED 192.168.64.7:22'), {
                    code: 'ECONNREFUSED',
                });
            }
            if (asked !== guest.print) {
                throw new Error('the guest answered with another host key');
            }
            if (!inside.lets(guestHomes[system] ?? '', key)) {
                throw new Error('admin@192.168.64.7: Permission denied (publickey)');
            }
            return await Promise.resolve(overheard(guest, inside));
        },
        root: sudoer,
        shelf: inProcess(),
        warn: (...said) => {
            inside.told.push(said.join(': '));
        },
    });
    const start = await lived(fleet, inside);
    return { ...start, dialed, program: guest.files()[programPath] };
}
