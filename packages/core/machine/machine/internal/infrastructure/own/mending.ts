import type { Admin, GuestRun } from '../../../../../engine/system/contract/root.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Marker } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Shell } from '../../application/gateway/guest.ts';
import { macOS } from '../../domain/machine.ts';
import { barred, closed, heard, laid, shut } from './closing.ts';
import { staying, writable } from './full.ts';
import { boot, LateError } from './late.ts';
import type { Locking } from './lockdown.ts';
import { joined, withoutCancel } from './said.ts';
import { stale } from './stale.ts';
import { answered, ended, flushed, folder, looked, marked, told } from './steps.ts';

// value: how long a guest restarted from inside is given to answer over the hypervisor's channel again, in milliseconds.
const restarting = 180_000;

const restarted: Admin = {
    command: { args: ['-r', 'now'], program: '/sbin/shutdown' },
    does: 'restart it, so its automatic session opens with its password',
};

// value: what the lockdown of a guest runs by this Mac's key, which is in already.
const byKey: readonly Admin[] = [
    barred,
    heard,
    folder,
    laid,
    closed,
    restarted,
    marked,
    flushed(macOS),
    looked,
    told,
    stale,
    writable,
];

// value: a guest at its address, and whether Spwn made it.
type Guest = { readonly address: string; readonly guest: string; readonly made: boolean };

// value: the host key a guest printed, as pinned, and the moment its boot is spent.
type Printed = { readonly deadline: number; readonly key: string };

export function over(shell: Shell): GuestRun {
    return async (context, argv, input) => {
        const ran = await shell.run(context, argv, input?.reveal());
        return { ...ran, output: new TextDecoder().decode(ran.output) };
    };
}

// invariant: the agent of a macOS guest lives in the session of `admin`, so a guest whose session does not open answers
// nothing over the hypervisor's channel, at any start. It still lets this Mac's key in by its own sshd, put in and
// proved before the password changed: the same closing runs there, under the host key already pinned. One that wrote
// what the session opens with, as after a cut, restarts the guest from inside, once, and answers nothing here: its
// agent is asked again. One that had nothing to write, as after a password a person set another way, leaves a guest that
// is closed: its lockdown ends by the key, so it stays up. Its owner is told that its session has a wrong password only
// when the guest read so, and otherwise that its agent did not answer; nothing is told of a marker that was not read. A closing that refuses is told as itself, never as a boot that is slow.
async function mended(
    context: Context,
    host: Locking,
    { guest, made }: Guest,
    shell: Shell,
): Promise<Marker | undefined> {
    if (host.root === undefined) {
        return undefined;
    }
    progressOf(context).step(`finish the lockdown of ${guest} by this Mac's key`);
    const authorized = await host.root(guest, made, over(shell)).authorize(context, byKey);
    try {
        return await staying(context, authorized, { ...host, guest }, async () => {
            await answered(context, authorized, [barred, heard, folder, laid]);
            const done = await shut(context, authorized);
            if (done.session) {
                progressOf(context).step(`restart ${guest}`);
                await authorized.run(context, restarted.command).catch(() => undefined);
                return;
            }
            const marker = await ended(context, authorized, { done, guest, tells: host.onNetwork });
            if (marker.read) {
                const seen = await authorized.run(context, stale.command);
                host.onNetwork.silent(guest, seen.exit === 0 ? 'stale' : 'unknown');
            }
            return marker;
        });
    } finally {
        await authorized.end(withoutCancel(context)).catch(() => undefined);
    }
}

// invariant: a guest is given its whole boot to answer over its agent. Only one that is late, and whose host key a
// lockdown pinned before, is then dialed by this Mac's key, under that print: one that does not answer there either is
// late as it was, which says nothing of its lockdown.
export async function answering(
    context: Context,
    host: Locking,
    at: Guest,
    print: (deadline: number) => Promise<string>,
): Promise<Marker | Printed> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    let late: unknown;
    try {
        return { deadline, key: await print(deadline) };
    } catch (error) {
        late = error;
    }
    const pinned = LateError.in(late) === undefined ? '' : await host.pinned(context, at.guest);
    if (pinned === '' || host.reach === undefined || host.keys === undefined) {
        throw late;
    }
    let shell: Shell;
    try {
        shell = await host.reach(context, at.address, pinned, { machine: at.guest });
    } catch (error) {
        throw joined(late, error);
    }
    let marker: Marker | undefined;
    try {
        marker = await mended(context, host, at, shell);
    } finally {
        await shell.close().catch(() => undefined);
    }
    if (marker !== undefined) {
        return marker;
    }
    const again = Date.now() + restarting;
    return { deadline: again, key: await print(again) };
}
