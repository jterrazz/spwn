import type { Context } from '../../../../../../kernel/confirmation/context.ts';
import type { Wrapped } from '../../../../composition.ts';

// value: the file of the device key, held in the memory of the process: what it holds, and how often it was written.
export class File implements Wrapped {
    held: Uint8Array | undefined;
    writes = 0;

    async read(_context: Context): Promise<Uint8Array | undefined> {
        return await Promise.resolve(this.held);
    }

    async lay(_context: Context, bytes: Uint8Array): Promise<boolean> {
        if (this.held !== undefined) {
            return await Promise.resolve(false);
        }
        this.held = Uint8Array.from(bytes);
        this.writes += 1;
        return await Promise.resolve(true);
    }
}
