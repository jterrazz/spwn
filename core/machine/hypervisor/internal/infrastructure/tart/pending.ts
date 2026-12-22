import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../contract/hypervisor.ts';
import { missing, unguarded } from '../../../contract/modes.ts';
import type { Pending } from '../../application/gateway/technology.ts';
import { absent, nothing, withoutCancel } from './said.ts';

const marker = '.spwn-pending';
const bound = 64;

function folder(name: string): string {
    return `${machines}/vms/${name}`;
}

// invariant: the reservation of a private boot lives in the guest's own folder, beside Tart's configuration. It
// belongs to that creation of the guest: a delete takes it away, a rename carries it, and a guest made again under
// the name has none.
export function pendingIn(files: () => Files | undefined): Pending {
    const held: Pending['held'] = async (context, name) => {
        try {
            const names = anImage(name) ? await files()?.list(context, folder(name)) : undefined;
            return names?.includes(marker) === true;
        } catch (error) {
            if (absent(error)) {
                return false;
            }
            throw error;
        }
    };
    const removed = async (context: Context, name: string): Promise<void> => {
        const door = files();
        const path = `${folder(name)}/${marker}`;
        const read = await door?.read(context, path, bound);
        if (door && read) {
            await door.remove(context, path, read.seen);
        }
    };
    return {
        held,
        reserve: async (context, name) => {
            const door = files();
            if (!door) {
                return;
            }
            if (!anImage(name) || !door.nonce) {
                throw unguarded.of(name);
            }
            try {
                await door.write(context, `${folder(name)}/${marker}`, {
                    data: door.nonce(),
                    mode: 0o600,
                    seen: nothing,
                });
            } catch (error) {
                throw absent(error) ? missing.of(name) : error;
            }
            return async () => {
                await removed(withoutCancel(context), name);
            };
        },
        settle: removed,
    };
}
