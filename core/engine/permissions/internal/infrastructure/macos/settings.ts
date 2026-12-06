import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Runner } from '../../../../system/contract/local.ts';
import type { Hears, Settings as Opens } from '../../application/gateway/gateway.ts';

const open = '/usr/bin/open';

// invariant: the one command the brick runs on this Mac, through the door: `open` of one pane of System Settings,
// which shows the owner a place and sends macOS no question. Its path is fixed, so no program of the owner's PATH
// stands for it.
export class Settings implements Opens {
    readonly #runner: Runner | undefined;

    constructor(runner: Runner | undefined) {
        this.#runner = runner;
    }

    async open(context: Context, pane: string): Promise<void> {
        if (this.#runner === undefined) {
            throw new Error('the engine was handed no door to this Mac');
        }
        const ran = await this.#runner.run(context, { args: [pane], program: open });
        if (ran.exit !== 0) {
            throw new Error(`${ran.output} ${ran.errors}`.trim());
        }
    }
}

// invariant: what the window told, held in the engine's memory alone and never written: absent until a window tells,
// so each permission reads as not read, then the last tell whole, which the next replaces.
export class Heard implements Hears {
    #words: ReadonlyMap<string, string> = new Map();

    async told(): Promise<ReadonlyMap<string, string>> {
        return await Promise.resolve(this.#words);
    }

    tell(words: ReadonlyMap<string, string>): void {
        this.#words = new Map(words);
    }
}
