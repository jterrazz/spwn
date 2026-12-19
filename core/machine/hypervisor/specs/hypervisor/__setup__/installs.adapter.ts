import type { Installed, Installs } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the programs installed on a computer, by their path, as the door reads them.
export class HeldInstalls implements Installs {
    readonly held: Map<string, Installed>;

    constructor(held: Readonly<Record<string, Installed>> = {}) {
        this.held = new Map(Object.entries(held));
    }

    async installed(_context: Context, path: string): Promise<Installed | undefined> {
        return await Promise.resolve(this.held.get(path));
    }
}
