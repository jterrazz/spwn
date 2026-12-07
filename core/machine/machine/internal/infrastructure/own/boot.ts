import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Admin, GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { unpinned, unreached } from '../../../contract/modes.ts';
import { answered, hostKey, printed, unkeyed, unprinted } from './lockdown.ts';
import type { Keys } from './lockdown.ts';
import { written } from './record.ts';
import type { Record } from './record.ts';
import { carries, channel, halted, joined, paused, withoutCancel } from './said.ts';
import type { At } from './said.ts';

// value: how long a guest that booted is given to print its host key over the hypervisor's channel, and the first and
// the longest wait between two asks, in milliseconds.
const boot = 120_000;
const firstWait = 250;
const longest = 5000;

// value: what a boot reads of the host whose machine it pins and keys: its records, the time a boot is given, this
// Mac's key, the port of root, whether Spwn made a guest, and Spwn's own ssh files written again.
export type Booting = {
    readonly book: Book<Record>;
    readonly boot: number;
    readonly keys: Keys | undefined;
    readonly led: (context: Context) => Promise<void>;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly root: ((name: string, made: boolean, run: GuestRun) => RootPort) | undefined;
    readonly spell: (context: Context) => Promise<void>;
};

// invariant: the print is the guest's host key, written as the record keeps it; the first print is pinned, and a print
// that is not the key pinned is refused and leaves the pin as it was. The key pinned is answered. A first pin leads
// Spwn's block in the owner's ssh configuration and writes Spwn's own files again; a file of his or of Spwn's that
// cannot be written leaves the pin, and the lockdown, as they are: the next reach writes Spwn's files again.
export async function pin(
    context: Context,
    host: Booting,
    guest: string,
    said: Ran,
): Promise<string> {
    const output = said.output.trim();
    const words = output === '' ? [] : output.split(/\s+/u);
    const key = words.slice(0, 2).join(' ');
    if (said.exit !== 0 || words.length < 2 || !hostKey.test(key)) {
        throw unprinted;
    }
    let first = false;
    await host.book.amend(context, guest, (kept, found) => {
        if (!found || kept === undefined) {
            throw notMade.of(guest);
        }
        const before = kept.host_key ?? '';
        if (before !== '' && before !== key) {
            throw new Error('it answers with a host key other than the one its first boot printed');
        }
        first = before === '';
        return written({ ...kept, host_key: key });
    });
    if (first) {
        await host.led(context).catch(() => undefined);
        await host.spell(context).catch(() => undefined);
    }
    return key;
}

// invariant: a machine never locked down is pinned from its own boot, over the hypervisor's channel into the guest and
// never over the network, so its host key is never taken on its first use: the key it prints at its first boot is
// pinned in its record, and every later boot must print that same key. A guest whose agent does not answer yet, or
// whose sshd has not made its key yet, is asked again, each wait twice the one before, until its boot is spent.
async function printedKey(context: Context, host: Booting, at: At): Promise<void> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    const print = [printed.command.program, ...(printed.command.args ?? [])];
    for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
        let why: unknown;
        const ran = await at.opened.exec(context, at.name, print).catch((error: unknown) => {
            why = error;
        });
        if (ran !== undefined) {
            try {
                await pin(context, host, at.name, {
                    errors: '',
                    exit: ran.exit,
                    output: ran.output,
                });
                return;
            } catch (error) {
                if (error !== unprinted) {
                    throw error;
                }
                why = error;
            }
        }
        const left = deadline - Date.now();
        if (left <= 0) {
            throw why;
        }
        if (!(await paused(context, Math.min(wait, left)))) {
            throw joined(why, context.signal.reason);
        }
    }
}

// value: whether a dial failed because the guest refused the connection, nothing listening at its port yet.
function refusedConnection(error: unknown): boolean {
    for (let at: unknown = error; typeof at === 'object' && at !== null;) {
        if (Reflect.get(at, 'code') === 'ECONNREFUSED') {
            return true;
        }
        at = Reflect.get(at, 'cause');
    }
    return false;
}

// invariant: a machine just started is dialed until its sshd listens, never once (plan amendment 108 (d)): a sshd
// started by its socket, as Ubuntu's, listens a moment after the guest's agent answered, so a dial the guest refuses
// the connection of is made again, each wait twice the one before, until its boot is spent. Any other failure of the
// dial, a host key that is not the one pinned or a key it does not let in, ends it at once.
export async function listened<T>(
    context: Context,
    host: Pick<Booting, 'boot'>,
    dial: () => Promise<T>,
): Promise<T> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
        try {
            return await dial();
        } catch (error) {
            const left = deadline - Date.now();
            if (!refusedConnection(error) || left <= 0) {
                throw error;
            }
            if (!(await paused(context, Math.min(wait, left)))) {
                throw joined(error, context.signal.reason);
            }
        }
    }
}

// value: how long a machine booted onto the network is waited for at an address of its own and for its ssh there, in
// milliseconds from its boot (plan amendment 210), and what is said while no such address was seen.
export const onNetwork = 90_000;
export const unseen =
    'no lease nor neighbour entry of its hardware address newer than its boot was seen';

// value: whether a dial failed for want of an answer at the address, or of an address: nothing listening yet, nothing
// answering at it, no route to it yet, or no address of the guest's own seen yet.
function unanswered(error: unknown): boolean {
    for (let at: unknown = error; typeof at === 'object' && at !== null;) {
        const code: unknown = Reflect.get(at, 'code');
        const message: unknown = Reflect.get(at, 'message');
        if (
            (typeof code === 'string' &&
                ['ECONNREFUSED', 'EHOSTDOWN', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT'].includes(code)) ||
            (typeof message === 'string' &&
                (message === unseen || /^dial tcp \S+: i\/o timeout$/u.test(message)))
        ) {
            return true;
        }
        at = Reflect.get(at, 'cause');
    }
    return false;
}

// invariant: a machine just booted onto the network is dialed at an address of its own newer than its boot, waited
// for, and dialed again while no address is seen or nothing answers at it, each wait twice the one before, until the
// window after its boot ends; it then fails in words that name what was waited for and the last thing met, and the
// start stops it `machine.unreached`. A host key that is not the one pinned, a key it does not let in, or any other
// failure of the dial ends it at once (plan amendment 210).
export async function reachedOnNetwork<T>(
    context: Context,
    window: { readonly ends: number; readonly span: number },
    dial: () => Promise<T>,
): Promise<T> {
    for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
        try {
            return await dial();
        } catch (error) {
            const left = window.ends - Date.now();
            if (!unanswered(error)) {
                throw error;
            }
            if (left <= 0) {
                const last = error instanceof Error ? error.message : String(error);
                throw new Error(
                    `waited ${String(window.span / 1000)} s after its boot onto the network for an address of its own newer than the boot, and for its ssh to answer there: ${last}`,
                    { cause: error },
                );
            }
            if (!(await paused(context, Math.min(wait, left)))) {
                throw joined(error, context.signal.reason);
            }
        }
    }
}

// invariant: a guest that printed no host key within its boot, or another, is stopped and is `machine.unpinned`.
export async function pinBehind(context: Context, host: Booting, at: At): Promise<void> {
    try {
        await printedKey(context, host, at);
    } catch (error) {
        throw unpinned.because(at.name, joined(error, await halted(context, at)));
    }
}

// invariant: the steps run as root only through the one port of root, handed whether this host holds the record that
// Spwn made the guest, each in its order until one fails.
export async function rooted(
    context: Context,
    host: Booting,
    at: At,
    steps: readonly Admin[],
): Promise<void> {
    const made = await host.made(context, at.name);
    if (host.root === undefined) {
        throw notMade.of(at.name);
    }
    const authorized = await host.root(at.name, made, channel(at)).authorize(context, steps);
    try {
        await answered(context, authorized, steps);
    } finally {
        await authorized.end(withoutCancel(context)).catch(() => undefined);
    }
}

// invariant: a machine never locked down is given this Mac's device key for its user `admin` at each of its boots, over
// the hypervisor's channel and as root through the one port of root, once its host key is pinned and before anything
// dials it, so a dial signing with that key is let in, whatever its system. A Mac with no device key puts nothing in,
// so a dial says why; a step that fails stops the machine, and the start answers `machine.unreached`.
export async function keyBehind(
    context: Context,
    host: Booting,
    at: At,
    system: string,
): Promise<void> {
    const { keys } = host;
    if (keys === undefined || host.root === undefined) {
        return;
    }
    let failed: unknown;
    try {
        await rooted(context, host, at, await keys.install(context, system));
        return;
    } catch (error) {
        if (carries(error, unkeyed)) {
            return;
        }
        failed = error;
    }
    const why = unreached.because(
        `${at.name}: this Mac's key was not put in for its user admin, so it was stopped`,
        failed,
    );
    throw joined(why, await halted(context, at));
}
