import type { Guests as Port } from '../../../internal/application/gateway/guest.ts';
import type { Guest } from './guest.ts';

// value: the guests of a Mac held in memory, by the machine's name: the print pinned for each on this Mac, and each
// guest answering with its own print; the pins read and the dials made, by name.
export class Guests {
    pins: ReadonlyMap<string, string>;
    readonly dialed: string[] = [];
    readonly pinned: string[] = [];
    readonly #of: ReadonlyMap<string, Guest>;

    constructor(pins: ReadonlyMap<string, string>, of: ReadonlyMap<string, Guest>) {
        this.pins = pins;
        this.#of = of;
    }

    // invariant: a dial is answered only when the guest of that name answers with the print dialed under, as ssh holds
    // the host key to its pin; any other answer is refused before anything runs there.
    port(): Port {
        return {
            dial: async (_context, name, fingerprint) => {
                this.dialed.push(name);
                const guest = this.#of.get(name);
                if (guest === undefined) {
                    throw new Error('no route to the guest');
                }
                if (guest.print !== fingerprint) {
                    throw new Error(
                        'the guest answered with another host key than the one pinned for it',
                    );
                }
                return await Promise.resolve(guest);
            },
            pinned: async (_context, name) => {
                this.pinned.push(name);
                return await Promise.resolve(this.pins.get(name) ?? '');
            },
        };
    }
}
