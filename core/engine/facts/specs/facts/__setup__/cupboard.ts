import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Worded } from '../../../contract/lasting.ts';
import { settled } from './clock.ts';
import type { Desk } from './desk.ts';

// value: a read of the engine's own over what the proof says is true of each cup, held back while `held`.
export class Cupboard {
    failure: Error | undefined;
    held = false;
    reads = 0;
    readonly truth = new Map([['red', 'whole']]);
    readonly #last: Worded<{ readonly cup: string }>;
    readonly #waits: (() => void)[] = [];

    constructor(desk: Desk, after: readonly string[] = ['cups.*'], name = 'cups.cracked') {
        this.#last = desk.last({
            fresh: { after, most: 60 },
            name,
            read: async (_context, key) => {
                this.reads += 1;
                const cup = this.truth.get(key) ?? '';
                if (this.held) {
                    await new Promise<void>((resolve) => {
                        this.#waits.push(resolve);
                    });
                }
                if (this.failure !== undefined) {
                    throw this.failure;
                }
                return { cup };
            },
        });
    }

    // value: what is said of a cup, and the moment it stands on.
    async dated(key: string, context: Context = background()): Promise<readonly [string, number]> {
        const word = await this.#last(context, key);
        if ('failure' in word) {
            const since = word.since === undefined ? 'never read' : 'not read since';
            return [`${word.failure.message}, ${since}`, word.since ?? 0];
        }
        return [word.said.cup, word.at];
    }

    async word(key: string): Promise<string> {
        const [said] = await this.dated(key);
        return said;
    }

    // value: answers the reads held back.
    async release(): Promise<void> {
        for (const go of this.#waits.splice(0)) {
            go();
        }
        await settled();
    }
}
