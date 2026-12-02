import { ask } from '../../../../../kernel/call/call.ts';
import type { Router } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { list } from '../../../../device/contract/device.ts';
import type { Book as Devices, Device } from '../../application/gateway/book.ts';

// invariant: the book is read through the device brick's contract alone, on the program's own list of calls.
export class Book implements Devices {
    readonly #peers: Router;

    constructor(peers: Router) {
        this.#peers = peers;
    }

    async devices(context: Context): Promise<readonly Device[]> {
        const listed = await ask(context, this.#peers, list, {});
        return listed.devices.map((one) => ({ fingerprint: one.fingerprint, name: one.name }));
    }
}
