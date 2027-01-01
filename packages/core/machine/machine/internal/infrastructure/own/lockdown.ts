import { createHash } from 'node:crypto';

import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type {
    Admin,
    Authorized,
    GuestRun,
    RootPort,
} from '../../../../../engine/system/contract/root.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor, Lockdown, Marker } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Shell } from '../../application/gateway/guest.ts';
import { macOS } from '../../domain/machine.ts';
import { barred, closed, heard, laid } from './closing.ts';
import { staying, writable } from './full.ts';
import { owing, renewed } from './hostkeys.ts';
import { awaited, awake, carried } from './late.ts';
import { answering } from './mending.ts';
import type { Record } from './record.ts';
import { carries, channel, joined, withoutCancel } from './said.ts';
import type { At } from './said.ts';
import { answered, ended, flushed, folder, looked, marked, printed, told } from './steps.ts';
import { unanswered } from './window.ts';
import type { Window } from './window.ts';

// value: the steps of a lockdown that are the same for every guest, in their order, after its print and its flush: that
// flush is asked again once the marker is left.
const closing: readonly Admin[] = [barred, heard, folder, laid, closed, marked, looked, told];

// value: this Mac's key for the user `admin` of a guest: the steps run as root in a guest of that system that put it
// in, and the login by that key, as `admin`, at the guest's address over the channel pinned to its host key, which
// proves it took.
export type Keys = {
    readonly install: (context: Context, system: string) => Promise<readonly Admin[]>;
    readonly prove: (context: Context, address: string, hostKey: string) => Promise<void>;
};

// value: the dial of a guest's own sshd at an address, as `admin`, answered only by the host key of the print handed,
// and what it is for, a command when nothing is said.
export type Brings = 'command' | 'door';
export type Reach = (
    context: Context,
    address: string,
    fingerprint: string,
    brings?: Brings,
) => Promise<Shell>;

// value: why a lockdown with no key of this Mac refuses, in the words its start fails with.
const keyless = new Error(
    'no key of this Mac can be put in it for its user admin, so its password is kept and it stays off the network',
);

// value: why no step puts a key in: this Mac holds no device key, or none was handed.
export const unkeyed = new Error('this Mac holds no device key');

// value: a guest that printed no host key, as its sshd has made none yet, or its agent ran no command.
export const unprinted = new Error('it printed no host key');

// value: the public line of a key `authorized_keys` trusts, of the one type a device key is, a Secure Enclave's
// P-256 key.
const keyLine = /^ecdsa-sha2-nistp256 [A-Za-z0-9+/]+=*$/u;

// value: a host key as its print says it: its type, `ssh-ed25519`, then its key in base64; a comment after them is
// not part of it.
export const hostKey = /^ssh-ed25519 [A-Za-z0-9+/]{68}$/u;

function fields(line: string): readonly string[] {
    const trimmed = line.trim();
    return trimmed === '' ? [] : trimmed.split(/\s+/u);
}

// value: where the user `admin` of a guest of that system lives, the owner it gives its files, and the program that
// gives them: macOS's, and every other system's, a Linux's.
function admin(system: string): readonly [home: string, owner: string, chown: string] {
    if (system === macOS) {
        return ['/Users/admin', 'admin:staff', '/usr/sbin/chown'];
    }
    return ['/home/admin', 'admin:admin', '/bin/chown'];
}

// value: this Mac's device key put in for the user `admin` of a guest, the one line its `authorized_keys` holds, and
// proved by a login at the guest's address over the dial pinned to its host key. Own answers the device key's public
// line.
export class Keyed implements Keys {
    readonly own: ((context: Context) => Promise<string>) | undefined;
    readonly reach: Reach | undefined;

    constructor(given: {
        readonly own?: (context: Context) => Promise<string>;
        readonly reach?: Reach;
    }) {
        this.own = given.own;
        this.reach = given.reach;
    }

    // invariant: the key's line reaches the guest as one word, never read by a shell as more: the step that writes it
    // hands it as the shell's first parameter. The line is the device key's type and key alone, its comment dropped; a
    // line that is not one P-256 key is refused before any step is named, and a Mac with no device key answers
    // `unkeyed`.
    async install(context: Context, system: string): Promise<readonly Admin[]> {
        if (this.own === undefined) {
            throw unkeyed;
        }
        let line = '';
        try {
            line = await this.own(context);
        } catch (error) {
            throw joined(unkeyed, error);
        }
        const [kind = '', key = ''] = fields(line);
        const own = `${kind} ${key}`;
        if (!keyLine.test(own)) {
            throw new Error("this Mac's device key is not one line of a P-256 key");
        }
        const [home, owner, chown] = admin(system);
        return [
            {
                command: { args: ['-p', `${home}/.ssh`], program: '/bin/mkdir' },
                does: 'make the folder of the keys its user admin trusts',
            },
            {
                command: {
                    args: [
                        '-c',
                        `[ "$(/bin/cat ${home}/.ssh/authorized_keys 2>/dev/null)" = "$1" ] || { umask 077 && printf '%s\\n' "$1" > ${home}/.ssh/authorized_keys; }`,
                        'sh',
                        own,
                    ],
                    program: '/bin/sh',
                },
                does: "trust this Mac's key alone for its user admin",
            },
            {
                command: { args: ['-R', owner, `${home}/.ssh`], program: chown },
                does: 'give that folder to its user admin',
            },
            {
                command: { args: ['700', `${home}/.ssh`], program: '/bin/chmod' },
                does: 'close that folder to everyone but its user admin',
            },
        ];
    }

    // invariant: the login is proved only over a dial whose host key has the print of the one pinned, as `admin`, by a
    // command that answered exit 0.
    async prove(context: Context, address: string, pinned: string): Promise<void> {
        if (this.reach === undefined) {
            throw new Error('this engine dials no machine');
        }
        const print = fingerprint(pinned);
        const shell = await this.reach(context, address, print);
        try {
            const ran = await shell.run(context, ['/usr/bin/true']);
            if (ran.exit !== 0) {
                throw new Error(`the login by this Mac's key answered exit ${String(ran.exit)}`);
            }
        } finally {
            await shell.close().catch(() => undefined);
        }
    }
}

// value: the print of a host key as the record pins it, `SHA256:` then the SHA-256 of its key in unpadded base64, as
// ssh writes it.
export function fingerprint(pinned: string): string {
    const words = fields(pinned);
    if (words.length !== 2 || !hostKey.test(pinned)) {
        throw new Error('no host key is pinned');
    }
    const blob = Buffer.from(words[1] ?? '', 'base64');
    return `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/[=]+$/u, '')}`;
}

// value: what a lockdown reads of the host whose machine it locks: the time a boot is given, whether Spwn made the
// guest, the port of root, this Mac's key, the pin of the key a guest printed, the print already pinned and the dial
// under it, and what its start has to tell its owner.
export type Locking = {
    readonly boot: number;
    readonly keys: Keys | undefined;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly onNetwork: Pick<Window, 'silent' | 'stays' | 'tells'>;
    readonly pin: (context: Context, guest: string, said: Ran) => Promise<string>;
    readonly pinned: (context: Context, guest: string) => Promise<string>;
    readonly reach: Reach | undefined;
    readonly root: ((name: string, made: boolean, run: GuestRun) => RootPort) | undefined;
};

// invariant: the host key a guest prints is on its disk before it is pinned the first time, as the boot ends by a cut.
async function printing(
    context: Context,
    host: Locking,
    { authorized, guest }: { readonly authorized: Authorized; readonly guest: string },
): Promise<Ran> {
    const said = await carried(
        async () => await authorized.run(context, printed.command),
        unprinted,
    );
    if (said.exit === 0 && (await host.pinned(context, guest)) === '') {
        await answered(context, authorized, [flushed(macOS)]);
    }
    return said;
}

// value: the step that makes the host keys of a new guest asked of it once its agent answers; a guest that owes none is
// asked nothing.
async function makesOwn(
    context: Context,
    host: Locking,
    { at, authorized }: { readonly at: At; readonly authorized: Authorized },
    own: readonly Admin[],
): Promise<void> {
    if (own.length > 0) {
        await awake(context, host, at);
        await answered(context, authorized, own);
    }
}

// invariant: the lockdown runs as root only through the one port of root, handed whether this host holds the record
// that Spwn made the guest, read again here and never a constant: a guest with no record runs nothing. The host key
// the guest prints is pinned in its record at its first lockdown, once it is on the guest's disk, and kept there
// whatever follows, the dial dropped after the print included; a guest that prints another key than the one pinned, or
// no key, is not locked down, and nothing more runs in it. A new machine makes its own host key first, so the key of
// its image is never pinned nor dialed (`hostkeys.ts`); one pinned before keeps its key. A guest that does not answer
// yet, or whose sshd has made no key or does not listen, is asked again until its boot is spent; this Mac's key is then
// tried (`mending.ts`), and a guest that does not answer it either is late, never said unlocked. The password of
// `admin` is changed only once this Mac's key is in and a login by it at the guest's address over the pinned channel
// answered, with password sign-in already off: with no key to put in, the lockdown refuses after the pin as `keyless`,
// and the password stays, so the owner is never locked out. The marker is left only after the guest tried the public
// password and macOS refused it, so an older one alone proves nothing.
export function lockdown(host: Locking, opened: Hypervisor, kept: Record): Lockdown {
    return {
        lock: async (context, guest, address): Promise<Marker> => {
            const made = await host.made(context, guest);
            if (host.root === undefined) {
                throw notMade.of(guest);
            }
            const host_key = await host.pinned(context, guest);
            const own = owing(opened, { ...kept, host_key }) ? [renewed] : [];
            const steps: Admin[] = [...own, printed, flushed(macOS), writable];
            let install: readonly Admin[] = [];
            let keyed = host.keys;
            let refusal: unknown = keyless;
            if (keyed !== undefined) {
                try {
                    install = await keyed.install(context, macOS);
                    steps.push(...install, ...closing);
                } catch (error) {
                    keyed = undefined;
                    refusal = joined(keyless, error);
                }
            }
            const run = channel({ name: guest, opened });
            const authorized = await host.root(guest, made, run).authorize(context, steps);
            const print = async (deadline: number): Promise<string> =>
                await awaited(
                    context,
                    { deadline, early: (error) => carries(error, unprinted) },
                    async (asked) => {
                        const said = await printing(asked, host, { authorized, guest });
                        return await host.pin(context, guest, said);
                    },
                );
            try {
                progressOf(context).step(`verify host key ${guest}`);
                await makesOwn(context, host, { at: { name: guest, opened }, authorized }, own);
                const from = await answering(context, host, { address, guest, made }, print);
                if ('read' in from) {
                    return from;
                }
                const { deadline, key } = from;
                const login = keyed;
                if (login === undefined) {
                    throw refusal;
                }
                return await staying(context, authorized, { ...host, guest }, async () => {
                    await answered(context, authorized, [...install, barred, heard]);
                    progressOf(context).step(`verify device login ${guest}`);
                    await awaited(context, { deadline, early: unanswered }, async (asked) => {
                        await login.prove(asked, address, key);
                    });
                    await answered(context, authorized, [folder, laid]);
                    return await ended(context, authorized, { guest, tells: host.onNetwork });
                });
            } finally {
                await authorized.end(withoutCancel(context)).catch(() => undefined);
            }
        },
    };
}

// value: whether a host key, its line `ssh-ed25519` then its key, is pinned in a record of the book.
export async function pinnedIn(
    context: Context,
    book: Book<Record>,
    line: string,
): Promise<boolean> {
    if (!hostKey.test(line)) {
        return false;
    }
    const listed = await book.list(context).catch(() => undefined);
    return listed?.[0].some((entry) => entry.document.host_key === line) === true;
}
