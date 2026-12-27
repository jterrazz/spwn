import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Marker } from '../../../../hypervisor/contract/hypervisor.ts';
import { macOS } from '../../domain/machine.ts';
import { script, shut } from './closing.ts';
import type { Closed } from './closing.ts';
import type { Window } from './window.ts';

// value: the lockdown of a guest running macOS, every step run as root inside it: its host key printed, so the first
// lockdown pins it; this Mac's key put in for its user `admin`, by the steps Keys names for macOS; password sign-in
// turned off in its sshd; the folder of its marker made; the public password of its image closed (`closing.ts`), which
// the guest proves by trying it; the command its owner sets one of his own by; then the marker left, and read back.
export const printed: Admin = {
    command: { args: ['/etc/ssh/ssh_host_ed25519_key.pub'], program: '/bin/cat' },
    does: 'print the host key of the machine',
};
export const folder: Admin = {
    command: { args: ['-p', '/var/db/spwn'], program: '/bin/mkdir' },
    does: "make the folder of the lockdown's marker",
};
export const marked: Admin = {
    command: { args: ['/var/db/spwn/locked'], program: '/usr/bin/touch' },
    does: 'leave the marker of the lockdown',
};
export const told: Admin = {
    command: { args: ['-f', '/var/db/spwn/untold'], program: '/bin/rm' },
    does: 'note that its owner was told of the new password',
};
export const looked: Admin = {
    command: { args: ['-f', '/var/db/spwn/locked'], program: '/bin/test' },
    does: 'read the marker of the lockdown back',
};

// value: all a guest wrote asked onto its disk, and waited for. macOS's own `sync` may return before that, so its volume
// is asked by the call that waits, `FSCTL_SYNC_VOLUME` with both its words, on the one volume it writes to.
const whole = script(
    'put what it wrote on its disk',
    String.raw`exec /usr/bin/perl -e 'open(my $at, "<", "/private/var/db") or die "$!"; my $how = pack("I", 3); syscall(245, fileno($at), 0x80044101, $how, 0) == -1 and die "$!"'`,
);
const synced: Admin = {
    command: { program: '/bin/sync' },
    does: whole.does,
};

export function flushed(system: string): Admin {
    return system === macOS ? whole : synced;
}

// invariant: each step runs in its order, and the first that fails or answers another exit than 0 ends the run.
export async function answered(
    context: Context,
    authorized: Authorized,
    steps: readonly Admin[],
): Promise<void> {
    for (const step of steps) {
        const ran = await authorized.run(context, step.command);
        if (ran.exit !== 0) {
            const said = ran.errors.trim();
            const why = said === '' ? '' : `: ${said}`;
            throw new Error(`${step.does} answered exit ${String(ran.exit)}${why}`);
        }
    }
}

// invariant: the end of a lockdown, the same by the guest's agent and by this Mac's key: the public password closed and
// refused by macOS, unless that was just done, then the marker left, all of it on the disk, and the marker read back: the
// boot behind the Mac ends by a cut, before the one onto the network. What the closing changed is told once, and noted as
// told only after the marker was read.
export async function ended(
    context: Context,
    authorized: Authorized,
    given: {
        readonly done?: Closed;
        readonly guest: string;
        readonly tells: Pick<Window, 'tells'>;
    },
): Promise<Marker> {
    const { untold } = given.done ?? (await shut(context, authorized));
    await answered(context, authorized, [marked, flushed(macOS)]);
    const ran = await authorized.run(context, looked.command);
    if (ran.exit === 0 && untold) {
        given.tells.tells(given.guest);
        await answered(context, authorized, [told]);
    }
    return { read: ran.exit === 0 };
}
