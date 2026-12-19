import { unstopped } from '../../contract/modes.ts';
import type { Held } from './held.ts';

export class Stops {
    readonly #refuses = new Set<string>();
    readonly #stops: PromiseWithResolvers<undefined>[] = [];
    readonly #held: PromiseWithResolvers<undefined>[] = [];

    unstoppable(name: string): this {
        this.#refuses.add(name);
        return this;
    }

    // value: the next stops, each of which stops its guest then answers only once it is let go, in the order held.
    holdingStops(stops: number): this {
        for (let held = 0; held < stops; held += 1) {
            const gate = Promise.withResolvers<undefined>();
            this.#stops.push(gate);
            this.#held.push(gate);
        }
        return this;
    }

    // value: the first stop still held answers.
    letStop(): void {
        this.#held.shift()?.resolve(undefined);
    }

    protected async stopped(name: string, guest: Held) {
        if (this.#refuses.has(name)) {
            throw unstopped.of(name);
        }
        guest.running = false;
        guest.onto = '';
        await (this.#stops.shift()?.promise ?? Promise.resolve());
    }
}
