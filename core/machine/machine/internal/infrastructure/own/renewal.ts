import { randomUUID } from 'node:crypto';

import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { unpinned } from '../../../contract/modes.ts';
import type { Disks } from './disks.ts';
import type { Record } from './record.ts';

// invariant: the claim stays on disk until verification succeeds. Only its own boot can use the candidate key.
const pending = Symbol('replacement verification');
const prefix = 'rebuild:';

export class Verification {
    readonly operation: string;
    readonly original: Record;
    key = '';

    readonly disks: Disks | undefined;

    constructor(original: Record, disks?: Disks) {
        this.disks = disks;
        this.operation = prefix + randomUUID();
        this.original = original;
    }

    boot(context: Context): Context {
        return withValue(context, pending, this);
    }
}

export function verifying(context: Context): undefined | Verification {
    const current = value(context, pending);
    return current instanceof Verification ? current : undefined;
}

export function permitted(context: Context, kept: Record): undefined | Verification {
    if (kept.operation?.startsWith(prefix) !== true) {
        return undefined;
    }
    const current = verifying(context);
    if (!current || current.operation !== kept.operation || current.original.id !== kept.id) {
        throw unpinned.of(`${kept.id}: unverified replacement`);
    }
    return current;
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
    if (verifying(context) === undefined) {
        return [];
    }
    return locked ? [rotate] : [rotate, reload];
}
