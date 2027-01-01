import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Ran } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import { barred, closed, heard, laid } from '../../../internal/infrastructure/own/closing.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { renewed } from '../../../internal/infrastructure/own/hostkeys.ts';
import type { Keys } from '../../../internal/infrastructure/own/lockdown.ts';
import { flushed } from '../../../internal/infrastructure/own/steps.ts';
import { owned, pinned, printed, sudoer } from '../owned.ts';

export function rooted(step: Admin): string {
    return ['as-root', step.command.program, ...(step.command.args ?? [])].join(' ');
}

// value: the lockdown as it runs in a guest, every step as root, around what closes the public password: the login by
// this Mac's key stands between password sign-in turned off and the password changed.
export const lockedAgain = [
    'as-root /bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
    'as-root /bin/cp /var/db/spwn/mac.pub /var/db/spwn/admin.keys',
    rooted(barred),
    rooted(heard),
    `login 192.168.64.5 as admin, pinned ${pinned}`,
    'as-root /bin/mkdir -p /var/db/spwn',
    rooted(laid),
    rooted(closed),
    'as-root /usr/bin/touch /var/db/spwn/locked',
    rooted(flushed(macOS)),
    'as-root /bin/test -f /var/db/spwn/locked',
];

// value: what a new guest is asked before its first host key is read: its agent answers, then it makes its own.
export const ownKey = ['true', rooted(renewed)];

// value: the first lockdown of a guest, which makes its own host key and puts it on its disk before it is pinned, changes
// its password and says so, and every one after it.
export const lockedDown = [
    ...ownKey,
    ...lockedAgain.slice(0, 1),
    rooted(flushed(macOS)),
    ...lockedAgain.slice(1),
    'as-root /bin/rm -f /var/db/spwn/untold',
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

// value: a guest whose first closing changes its password, as its own words say, unless answer says otherwise.
export function lockable(
    answer?: (line: string) => Promise<Ran | undefined>,
    asking?: Parameters<typeof owned>[3],
): Locking {
    let fresh = true;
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
        if (line === lockedAgain[0]) {
            return { exit: 0, output: `${printed}\n` };
        }
        const said = await answer?.(line);
        if (said !== undefined) {
            return said;
        }
        const changes = line === rooted(closed) && fresh;
        fresh &&= !changes;
        return { exit: 0, output: changes ? 'session\nuntold\n' : '' };
    };
    const host = owned(technology, inProcess(), undefined, asking);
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
