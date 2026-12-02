import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Runner } from '../../../../system/contract/local.ts';
import type { Settings as Opens, Told } from '../../application/gateway/gateway.ts';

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

// invariant: what the window told, while no window tells the engine anything: every permission it reads is absent,
// so each reads as not read.
export const untold: Told = { told: async () => await Promise.resolve(new Map<string, string>()) };
