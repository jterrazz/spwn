import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { hostFailed } from '../../../contract/modes.ts';
import { verifying } from './renewal.ts';

export function binding(context: Context) {
    const verification = verifying(context);
    if (verification && !verification.disks) {
        throw hostFailed.of(`${verification.original.id}: no disk identity`);
    }
    return verification?.disks;
}

const refused = async (): Promise<never> =>
    await Promise.reject(hostFailed.of('unexpected disk change'));

// invariant: the verification call carries its disk checks into ordinary boot, guest commands,
// graceful poweroff and every fallback stop, including those made after cancellation.
export async function conditional(
    context: Context,
    open: (context: Context) => Promise<Hypervisor>,
): Promise<Hypervisor> {
    const disks = binding(context);
    if (!disks) {
        return await open(context);
    }
    const { opened } = disks;
    const prove = async (given: Context, name: string, starting = false) => {
        const role = disks.original.name === name ? 'original' : 'replacement';
        if (name !== disks[role].name || (starting && role !== 'replacement')) {
            throw hostFailed.of(`${name}: unexpected guest`);
        }
        await disks.pair(given, role, starting ? false : undefined);
    };
    return {
        console: opened.console.bind(opened),
        guests: opened.guests.bind(opened),
        leased: opened.leased.bind(opened),
        located: opened.located.bind(opened),
        sized: opened.sized.bind(opened),
        create: refused,
        delete: refused,
        fetch: refused,
        opened: refused,
        rename: refused,
        resize: refused,
        start: async (given, name, asked) => {
            await prove(given, name, true);
            await opened.start(given, name, asked);
        },
        exec: async (given, name, command, within) => {
            await prove(given, name);
            return await opened.exec(given, name, command, within);
        },
        stop: async (given, name) => {
            await prove(given, name);
            await opened.stop(given, name);
        },
    };
}
