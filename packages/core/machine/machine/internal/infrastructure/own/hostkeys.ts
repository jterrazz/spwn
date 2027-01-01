import type { Admin } from '../../../../../engine/system/contract/root.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { script } from './closing.ts';
import type { Record } from './record.ts';

// value: the host keys of a guest made again inside it, as its own sshd makes them: a clone holds those of its image.
//
// invariant: the new keys are made aside, whole and on the disk, before one of the former goes: a type the new ones do
// not hold is deleted, each other is renamed over, and a certificate a person put in an image of theirs stays. So a
// guest never has no host key, and a run that failed or was cut leaves one the next run replaces, as nothing of it was
// pinned. A sshd that runs serves the new keys before this answers: macOS starts one for each login, and one that stays
// is started again where systemd runs it, else told to read its files again.
export const renewed: Admin = script(
    'make its own host keys, in place of those of its image',
    String.raw`
umask 022
cd /etc/ssh && /bin/rm -rf .spwn && /bin/mkdir -m 700 .spwn .spwn/etc .spwn/etc/ssh || exit 1
/usr/bin/ssh-keygen -A -f .spwn > /dev/null || exit 1
[ -s .spwn/etc/ssh/ssh_host_ed25519_key ] && [ -s .spwn/etc/ssh/ssh_host_ed25519_key.pub ] || exit 1
/bin/sync
for one in ssh_host_*_key ssh_host_*_key.pub; do
    [ -e ".spwn/etc/ssh/$one" ] || /bin/rm -f "$one" || exit 1
done
/bin/mv -f .spwn/etc/ssh/ssh_host_* . && /bin/rm -rf .spwn || exit 1
if [ -d /run/systemd/system ]; then
    for one in ssh.service sshd.service; do
        if [ "$(systemctl show -p LoadState --value "$one")" = loaded ]; then
            exec systemctl try-restart "$one"
        fi
    done
fi
[ ! -s /run/sshd.pid ] || kill -HUP "$(/bin/cat /run/sshd.pid)"
`,
);

// value: whether the first start of a machine still owes it its own host key: its record says so, and has pinned none. A
// record written before Spwn made them says nothing, so the key of a machine made then is never changed; a hypervisor
// that runs no guest of its own has none to change.
export function owing(opened: Pick<Hypervisor, 'nativeGuests'>, kept: Record): boolean {
    return (
        kept.host_key_due === true && (kept.host_key ?? '') === '' && opened.nativeGuests !== false
    );
}
