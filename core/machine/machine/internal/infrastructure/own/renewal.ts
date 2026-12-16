import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the original disk's pin, scoped to the replacement's verification boot alone.
const previous = Symbol('previous host key');

export function replacing(context: Context, pin: string | undefined): Context {
    return withValue(context, previous, pin ?? '');
}

export function distinct(context: Context, key: string): void {
    if (value(context, previous) === key) {
        throw new Error('the replacement needs a new host key');
    }
}

// invariant: the replacement alone gets a new Ed25519 host key through its guest root port before the first print.
// The private key never leaves the guest. The systemd service reloads its identity if running. On macOS each connection starts its own sshd.
const rotate: Admin = {
    does: 'give the replacement its own SSH host key',
    command: {
        program: '/bin/sh',
        args: [
            '-c',
            `set -eu
cd "$1"
umask 077
work=$(/usr/bin/mktemp -d ./spwn-host.XXXXXXXX)
trap '/bin/rm -f "$work/key" "$work/key.pub"; /bin/rmdir "$work"' EXIT
/usr/bin/ssh-keygen -q -t ed25519 -N '' -C '' -f "$work/key"
/bin/mv -f "$work/key" ssh_host_ed25519_key
/bin/mv -f "$work/key.pub" ssh_host_ed25519_key.pub
/bin/chmod 644 ssh_host_ed25519_key.pub`,
            'spwn',
            '/etc/ssh',
        ],
    },
};
const reload: Admin = {
    does: 'restart the guest SSH service if it is running',
    command: { program: '/usr/bin/systemctl', args: ['try-restart', 'ssh.service'] },
};

export function renewal(context: Context, locked: boolean): readonly Admin[] {
    if (value(context, previous) === undefined) {
        return [];
    }
    return locked ? [rotate] : [rotate, reload];
}
