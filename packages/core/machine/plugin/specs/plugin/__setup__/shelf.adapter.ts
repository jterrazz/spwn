import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Process } from '../../../../../kernel/record/process.ts';
import { store } from '../../../composition.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function older(versions: string): string {
    return versions.replaceAll(/"version":"[^"]*"/gu, '"version":"0.1"');
}

// value: a shelf of the proofs held in memory; a write it is told to refuse leaves what it held. Told what to do as it
// writes, it does it before each write, as the world may change between a plan and its steps.
export class Shelf extends Process {
    refused = false;
    putting: (() => void) | undefined;

    override async put(
        context: Context,
        storeName: string,
        key: string,
        document: Uint8Array,
    ): Promise<void> {
        if (this.refused) {
            throw new Error('the disk is full');
        }
        this.putting?.();
        await super.put(context, storeName, key, document);
    }

    // value: a record of the proofs laid by hand, as written, judged by nothing.
    lay(key: string, document: string): void {
        this.plant(store.name, key, encoder.encode(document));
    }

    // value: every record says its packages are at an earlier version, so what their managers hold now is newer.
    async aged(context: Context): Promise<void> {
        for (const [key, row] of await this.rows(context)) {
            this.lay(key, row.replace(/"versions":\[[^\]]*\]/u, older));
        }
    }

    // value: every row of the store of installs, by its key, as the shelf holds it now.
    async rows(context: Context): Promise<ReadonlyMap<string, string>> {
        const rows = await this.list(context, store.name);
        return new Map(rows.map((row) => [row.key, decoder.decode(row.document)]));
    }
}
