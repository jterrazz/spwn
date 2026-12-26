import type { Admin } from '../../../../../../engine/system/contract/root.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import type { Ran } from '../../../../../hypervisor/contract/hypervisor.ts';
import { Technology } from '../../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import type { Order } from '../../../../internal/domain/machine.ts';
import type { Host } from '../../../../internal/infrastructure/own/host.ts';
import type { Keys } from '../../../../internal/infrastructure/own/lockdown.ts';
import { owned, pinned, printed, sudoer } from '../../__setup__/owned.ts';

// value: the lockdown as it runs in the guest, every step as root, and the login by this Mac's key between the key
// put in and the password taken away.
export const lockedDown = [
    'as-root /bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
    'as-root /bin/cp /var/db/spwn/mac.pub /var/db/spwn/admin.keys',
    `login 192.168.64.5 as admin, pinned ${pinned}`,
    'as-root /usr/bin/dscl . -delete /Users/admin ShadowHashData',
    'as-root /bin/mkdir -p /var/db/spwn',
    'as-root /usr/bin/touch /var/db/spwn/locked',
    'as-root /bin/test -f /var/db/spwn/locked',
];

export const order: Order = {
    ephemeral: false,
    image: 'macos',
    mounts: [],
    id: 'mac-1',
    name: 'mac-1',
    network: 'bridged',
    size: { cpus: 0, disk: 0, memory: 0 },
};

// value: a Mac whose image `macos` declares a lockdown, over the hypervisor's own sequence on a technology held in
// memory, with the port of root of the proofs; what runs in the guest is said, and answered by answer.
type Locking = {
    readonly handed: boolean[];
    readonly host: Host;
    readonly ran: string[];
    readonly technology: Technology;
};

// value: a key of this Mac for the proofs: one step as root puts it in, and its login is said where the guest's lines
// are, so their order is seen; a refusing one is a key whose login is refused, as a guest that never took it.
export function keyed(ran: string[], refusing = false): Keys {
    const step: Admin = {
        command: { args: ['/var/db/spwn/mac.pub', '/var/db/spwn/admin.keys'], program: '/bin/cp' },
        does: "put this Mac's key in for admin",
    };
    return {
        install: async () => await Promise.resolve([step]),
        prove: async (_context, address, hostKey) => {
            if (refusing) {
                throw new Error('the login by the key was refused');
            }
            ran.push(`login ${address} as admin, pinned ${hostKey}`);
            await Promise.resolve();
        },
    };
}

export function lockable(answer?: (line: string) => Promise<Ran>): Locking {
    const technology = new Technology({ disk: 256, name: 'macos' })
        .mac('macos')
        .leases('mac-1', 'behind', '192.168.64.5')
        .leases('mac-1', 'bridged', '10.0.0.5')
        .leases('mac-2', 'behind', '192.168.64.6')
        .leases('mac-2', 'bridged', '10.0.0.6');
    const ran: string[] = [];
    const handed: boolean[] = [];
    technology.inside = async (_name, command) => {
        const line = command.join(' ');
        ran.push(line);
        if (line === lockedDown[0]) {
            return { exit: 0, output: `${printed}\n` };
        }
        return answer === undefined ? { exit: 0, output: '' } : await answer(line);
    };
    const host = owned(technology, inProcess());
    host.locks = async (_context, image) => await Promise.resolve(image === 'macos');
    host.keys = keyed(ran);
    host.root = (name, spwns, run) => {
        handed.push(spwns);
        return sudoer(name, spwns, run);
    };
    return { handed, host, ran, technology };
}

// value: whether mac-1 runs, and whether the hypervisor was ever asked to boot it onto the network.
export function bridged(technology: Technology): readonly [string, boolean] {
    return [technology.where('mac-1'), technology.asked().some((said) => said.startsWith('onto '))];
}
