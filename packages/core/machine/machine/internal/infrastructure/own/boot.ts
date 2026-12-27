import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Admin, GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { noKey, unpinned, unreached, unready } from '../../../contract/modes.ts';
import { macOS } from '../../domain/machine.ts';
import { awaited, boot, carried, firstWait, LateError, longest, over } from './late.ts';
import { answered, hostKey, printed, sealed, unkeyed, unprinted } from './lockdown.ts';
import type { Keys } from './lockdown.ts';
import { verified, written } from './record.ts';
import type { Record } from './record.ts';
import { refused } from './refused.ts';
import { carries, channel, halted, joined, paused, withoutCancel, words } from './said.ts';
import type { At } from './said.ts';

// value: what a boot reads of the host whose machine it pins and keys: its records, the time a boot is given, this
// Mac's key, whether Spwn made an image and locks a machine made from it, the port of root, whether Spwn made a guest,
// and Spwn's own ssh files written again.
export type Booting = {
    readonly book: Book<Record>;
    readonly boot: number;
    readonly keys: Keys | undefined;
    readonly knows?: ((context: Context, image: string) => Promise<boolean>) | undefined;
    readonly locks?: ((context: Context, image: string) => Promise<boolean>) | undefined;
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
    const fields = output === '' ? [] : output.split(/\s+/u);
    const key = fields.slice(0, 2).join(' ');
    if (said.exit !== 0 || fields.length < 2 || !hostKey.test(key)) {
        throw unprinted;
    }
    let first = false;
    await host.book.amend(context, guest, (kept, found) => {
        if (!found || kept === undefined) {
            throw notMade.of(guest);
        }
        verified(kept);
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
// pinned in its record, and every later boot must print that same key. A guest whose agent or whose key is not there yet
// is asked again, each wait twice the one before and no ask longer than what its boot has left, until that is spent.
async function printedKey(context: Context, host: Booting, at: At): Promise<void> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    const print = [printed.command.program, ...(printed.command.args ?? [])];
    for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
        let why: unknown;
        const ran = await at.opened
            .exec(context, at.name, print, { within: Math.max(deadline - Date.now(), 1) })
            .catch((error: unknown) => {
                if (over(error)) {
                    throw error;
                }
                why = error;
            });
        if (ran !== undefined) {
            try {
                await pin(context, host, at.name, { errors: '', ...ran });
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
            throw new LateError(`it did not finish starting: ${words(why)}`, { cause: why });
        }
        if (!(await paused(context, Math.min(wait, left)))) {
            throw joined(why, context.signal.reason);
        }
    }
}

// value: how long a starting guest is given to answer one ask, in milliseconds, and what an ask it left unanswered is.
const oneAsk = 10_000;
const asleep = new Error('its agent answers no command yet');

// invariant: a guest nothing has asked yet is handed to its first question only once its agent answered, and has its
// whole boot to do it: an ask left unanswered is stopped and made again until that boot is spent, and is then
// `LateError`. A cancel, or the word that the guest ended or is gone, ends it at once.
export async function awake(
    context: Context,
    host: Pick<Booting, 'boot'>,
    { name, opened }: At,
): Promise<void> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    await awaited(context, { deadline, early: (why) => carries(why, asleep) }, async (asked) => {
        const { exit } = await carried(
            async () => ({
                errors: '',
                ...(await opened.exec(asked, name, ['true'], { within: oneAsk })),
            }),
            asleep,
        );
        if (exit !== 0) {
            throw asleep;
        }
    });
}

// value: the codes of a dial nothing answered yet: no sshd listening, or no network of the guest up. Bun 1.5 names each
// apart, where the one before it called them all a refused connection.
const early = /^(?:ECONNREFUSED|EHOSTDOWN|EHOSTUNREACH|ENETUNREACH)$/u;

// value: whether a dial failed because the guest is not there to answer it yet.
function tooEarly(error: unknown): boolean {
    for (let at: unknown = error; typeof at === 'object' && at !== null;) {
        if (early.test(String(Reflect.get(at, 'code')))) {
            return true;
        }
        at = Reflect.get(at, 'cause');
    }
    return false;
}

// invariant: a machine just started is dialed until its sshd listens, never once: a sshd started by its socket, as
// Ubuntu's, listens a moment after the guest's agent answered, so a dial it refuses or cannot be reached by is made
// again, each wait twice the one before, until its boot is spent. Any other failure of the dial, a host key that is not
// the one pinned or a key it does not let in, ends it at once.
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
            if (!tooEarly(error) || left <= 0) {
                throw error;
            }
            if (!(await paused(context, Math.min(wait, left)))) {
                throw joined(error, context.signal.reason);
            }
        }
    }
}

// invariant: a guest that prints another host key than its own is stopped and is `machine.unpinned`. One that printed
// none within its boot, or ended in it, is stopped too and is `machine.unready`: nothing was read that speaks against it.
export async function pinBehind(context: Context, host: Booting, at: At): Promise<void> {
    try {
        await printedKey(context, host, at);
    } catch (error) {
        const mode = over(error) || LateError.in(error) !== undefined ? unready : unpinned;
        const why = joined(error, await halted(context, at));
        throw refused(at.name, error) ?? mode.because(at.name, why);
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

// invariant: a guest an image is made from keeps no login its base gave that Spwn did not lock. On Linux the
// password of `admin` is locked as root, through the one port of root, so a guest with no record runs nothing; a
// step that answers another exit than 0 refuses. A macOS guest keeps it: the lockdown every machine made from its
// image runs at each start takes it away before the network. Any other system is refused.
export async function sealedFor(
    context: Context,
    host: Booting,
    at: At,
    system: string,
): Promise<void> {
    if (system === macOS) {
        return;
    }
    if (system !== 'linux') {
        throw new Error(
            `${at.name} runs no system whose own login Spwn knows how to lock: ${system}`,
        );
    }
    await rooted(context, host, at, [sealed]);
}

// invariant: a machine never locked down is given this Mac's device key for its user `admin` at each of its boots, over
// the hypervisor's channel and as root through the one port of root, once its host key is pinned and before anything
// dials it, so a dial signing with that key is let in, whatever its system. Earlier records keep their previous behavior.
// A missing required key or a step that fails stops the machine, and the start answers `machine.unreached`.
export async function keyBehind(
    context: Context,
    host: Booting,
    at: At,
    login: { readonly system: string; readonly steps: readonly Admin[] | undefined },
): Promise<void> {
    const { keys } = host;
    let failed: unknown;
    try {
        if (!keys || !host.root) {
            throw unkeyed;
        }
        const steps = login.steps ?? (await keys.install(context, login.system));
        await rooted(context, host, at, steps);
        return;
    } catch (error) {
        if (!login.steps && (error === unkeyed || carries(error, unkeyed))) {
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

// invariant: an image Spwn fetched or built keeps no login but this Mac's key, so the key is resolved before a name is
// claimed or a clone asked. The installation steps run only inside the guest, after its host key has been pinned. An
// image made by hand has a login its owner knows: nothing is asked of it, and the machine is made without the key.
export async function prepared(
    context: Context,
    host: Booting,
    opened: At['opened'],
    image: string,
): Promise<readonly Admin[] | undefined> {
    const { keys, knows, locks, root } = host;
    if (opened.nativeGuests === false || !locks || (await knows?.(context, image)) !== true) {
        return;
    }
    const system = (await locks(context, image)) ? 'macos' : 'linux';
    try {
        if (!keys || !root) {
            throw unkeyed;
        }
        return await keys.install(context, system);
    } catch (error) {
        throw noKey.because(image, error);
    }
}

// value: what the owner of a machine made from an image Spwn did not make should know, none for any other.
export async function noteOf(
    context: Context,
    host: Pick<Booting, 'knows'>,
    image: string,
): Promise<string | undefined> {
    return (await host.knows?.(context, image)) === false
        ? `Spwn did not make the image ${image} and does not know how its login was set, so it will never remove or change a password it did not set.`
        : undefined;
}

// invariant: an existing pin marks an earlier login. For a first native boot, resolve the device key
// before dispatch so a missing key cannot leave a new pin that looks like an earlier login.
export async function firstKey(context: Context, host: Booting, at: At, kept: Record) {
    if ((kept.host_key ?? '') !== '') {
        return;
    }
    return await prepared(context, host, at.opened, kept.image);
}
