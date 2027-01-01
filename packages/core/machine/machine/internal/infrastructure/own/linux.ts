import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { linux } from '../../../../hypervisor/contract/hypervisor.ts';
import { unlocked, unreached, unready } from '../../../contract/modes.ts';
import { macOS } from '../../domain/machine.ts';
import { rooted, rootedOr } from './boot.ts';
import type { Booting } from './boot.ts';
import { script } from './closing.ts';
import { unwritable, writable } from './full.ts';
import { owing, renewed } from './hostkeys.ts';
import { awaited, awake, boot, LateError, over } from './late.ts';
import { unkeyed } from './lockdown.ts';
import { closedNow, stillOpen, unclosed, unread } from './notes.ts';
import { systemOf } from './record.ts';
import type { Record } from './record.ts';
import { refused } from './refused.ts';
import { carries, channel, halted, joined, withoutCancel } from './said.ts';
import type { At } from './said.ts';
import { flushed } from './steps.ts';
import { unanswered } from './window.ts';
import type { Window } from './window.ts';

// value: the password `admin` of the user `admin`, which every base of a registry publishes, tried in a guest running
// Linux by the program its own logins ask. Exit 0 only on that program's word that it is refused, 3 when it opens the
// account, 2 for any other answer, which proves nothing.
const trying = String.raw`
printf 'admin\000' | /usr/sbin/unix_chkpwd admin nullok > /dev/null 2>&1
case $? in 7) exit 0 ;; 0) exit 3 ;; *) exit 2 ;; esac
`.trim();

// value: that password taken away. A star is no hash, so no password opens the account and none can be unlocked back,
// and unlike a lock it never has a sshd refuse a key. The program writes a whole new file and renames it.
// invariant: what stops a guest cuts it, and a rename no one asked the disk for is lost with it: the guest then has its
// former password again. So the file and its folder are asked onto the disk by name, which says a failure, before
// anything is said done; and what was written before, the key among it, is there first.
const closing = String.raw`
/bin/sync && /usr/sbin/usermod -p '*' admin && /bin/sync /etc/shadow /etc && /bin/sync || exit 1
`.trim();

export const tried = script('try the public password of its user admin', trying);

// value: the login a Linux base gives its user `admin`, closed in the guest an image is made from, whatever it is there.
export const sealed = script(
    'take away the password of its user admin, which its base gave it, and try it',
    `${closing}\n${trying}`,
);

// value: the same in a machine that has its owner, once more only when that very password still opens it.
export const shut = script(
    'take away the public password of its user admin, and try it',
    `(${trying})\ncase $? in 0) exit 0 ;; 3) ;; *) exit 2 ;; esac\n${closing}\n${trying}`,
);

// invariant: a guest an image is made from keeps no login its base gave that Spwn did not close, and its stop is a cut,
// so all it wrote is on its disk before it. On Linux the password of `admin` is taken away as root, by the one port of
// root, so a guest with no record runs nothing. macOS keeps it: each start of a machine of its image changes it before
// the network. An exit other than 0 refuses, and no other system passes.
export async function sealedFor(
    context: Context,
    host: Booting,
    at: At,
    system: string,
): Promise<void> {
    if (system !== macOS && system !== linux) {
        throw new Error(
            `${at.name} runs no system whose own login Spwn knows how to lock: ${system}`,
        );
    }
    await rooted(context, host, at, [system === macOS ? flushed(macOS) : sealed]);
}

// invariant: a machine made from an image, started for it, says itself that the public password opens nothing.
export async function readBack(context: Context, host: Booting, at: At): Promise<void> {
    await rooted(context, host, at, [tried]);
}

// value: what a start reads to close a machine: what a boot reads, where the machine answers, and what its owner is told.
type Closing = Booting & {
    readonly address: (context: Context, name: string) => Promise<string>;
    readonly onNetwork: Pick<Window, 'notes'>;
};

// value: whether a login by the key may answer later: its sshd does not listen, or no address of it was seen yet.
function early(error: unknown): boolean {
    return unanswered(error) || (error instanceof Error && error.message === unaddressed);
}

// value: why a machine that has just started has no address yet.
export const unaddressed = 'no address of it was found';

async function provedKey(context: Context, host: Closing, name: string): Promise<void> {
    const { book, keys } = host;
    if (keys === undefined) {
        throw new Error('this Mac holds no device key');
    }
    const [kept] = await book.get(context, name);
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    await awaited(context, { deadline, early }, async (asked) => {
        await keys.prove(asked, await host.address(asked, name), kept?.host_key ?? '');
    });
}

// invariant: a machine never locked down is given this Mac's device key for its user `admin` at each of its boots, over
// the hypervisor's channel and as root through the one port of root, once its host key is pinned and before anything
// dials it, so a dial signing with that key is let in, whatever its system. Earlier records keep their previous behavior.
// A missing required key or a step that fails stops the machine, and the start answers `machine.unreached`; but on a
// disk that takes no write, a guest the key already opens is left as it is.
async function keyBehind(
    context: Context,
    host: Closing,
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
        await rootedOr(context, host, at, {
            also: writable,
            failed: async (authorized, error) => {
                if ((await unwritable(context, authorized)) === undefined) {
                    throw error;
                }
                await provedKey(context, host, at.name).catch((error_: unknown) => {
                    throw joined(error, error_);
                });
            },
            steps,
        });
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

// value: that password taken away, and what the owner reads of it. A program that failed may have done it all the same,
// so the guest is asked again.
async function shutBehind(context: Context, authorized: Authorized, id: string): Promise<string> {
    const ran = await authorized.run(context, shut.command);
    const now = ran.exit === 0 ? ran : await authorized.run(context, tried.command);
    if (now.exit === 0) {
        return closedNow(id);
    }
    const why = await unwritable(context, authorized);
    const said = `${shut.does} answered exit ${String(ran.exit)} ${ran.errors.trim()}`.trim();
    return now.exit === 3 ? unclosed(id, why, said) : unread(id);
}

// invariant: a machine running Linux is closed by what it says itself, never by a record: at each start it tries the
// public password, and one it refuses is left as it is, with nothing written or said, so a password its owner chose is
// never touched. One made from an image of Spwn that it still opens, as every image was before its builds asked the
// disk, loses it, but only once a login by this Mac's key answered, so nobody is locked out: with no such login it
// runs as it was and each start says so. A cut leaves the password open or closed, whole, and the next start reads
// which. The password of an image Spwn does not know is its owner's: it is only said. One Spwn may close, and could
// not, as on a disk that is full or read-only, runs on as it was: a closing never takes a machine from its owner, who
// reads that it is still open and why, at each start until one closes it.
async function closedBehind(context: Context, host: Closing, at: At, image: string): Promise<void> {
    const { knows, onNetwork, root } = host;
    const { name: id } = at;
    if (knows === undefined || root === undefined || at.opened.nativeGuests === false) {
        return;
    }
    const made = await host.made(context, id);
    const authorized = await root(id, made, channel(at)).authorize(context, [
        tried,
        shut,
        writable,
    ]);
    try {
        const seen = await authorized.run(context, tried.command);
        if (seen.exit === 0) {
            return;
        }
        const ours = await knows(context, image);
        if (seen.exit !== 3 || !ours) {
            if (seen.exit === 3 || ours) {
                onNetwork.notes(id, seen.exit === 3 ? stillOpen(id) : unread(id));
            }
            return;
        }
        progressOf(context).step(`verify device login ${id}`);
        try {
            await provedKey(context, host, id);
        } catch (error) {
            context.signal.throwIfAborted();
            onNetwork.notes(id, stillOpen(id, error));
            return;
        }
        onNetwork.notes(id, await shutBehind(context, authorized, id));
    } finally {
        await authorized.end(withoutCancel(context)).catch(() => undefined);
    }
}

// invariant: a machine never locked down makes its own host key at its first start, once its agent answers and before one
// is read to be pinned, over the hypervisor's channel and as root through the one port of root. It is asked once: what it
// left half done would answer a second ask of the same boot. A step that fails stops the machine, its record still owing
// it the key, so its next start makes it from the beginning.
export async function ownKeys(
    context: Context,
    host: Booting,
    at: At,
    kept: Record,
): Promise<void> {
    if (!owing(at.opened, kept)) {
        return;
    }
    try {
        await awake(context, host, at);
        await rooted(context, host, at, [renewed]);
    } catch (error) {
        const why = joined(error, await halted(context, at));
        const twoRun = refused(at.name, error);
        if (twoRun !== undefined) {
            throw twoRun;
        }
        if (LateError.in(error) !== undefined || over(error)) {
            throw unready.because(at.name, why);
        }
        throw unreached.because(
            `${at.name}: its own host key was not made, so it was stopped`,
            why,
        );
    }
}

// invariant: this Mac's key is put in at every boot, then the public password is closed. Only a start that is cancelled,
// or a guest that no longer answers the port of root, stops the machine here.
export async function enteredBehind(
    context: Context,
    host: Closing,
    at: At,
    given: { readonly kept: Record; readonly steps: readonly Admin[] | undefined },
): Promise<void> {
    const { kept, steps } = given;
    const system: string = systemOf(kept);
    await keyBehind(context, host, at, { steps, system });
    if (system !== linux) {
        return;
    }
    try {
        await closedBehind(context, host, at, kept.image);
    } catch (error) {
        throw unlocked.because(at.name, joined(error, await halted(context, at)));
    }
}
