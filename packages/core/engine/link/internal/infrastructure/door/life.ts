import type { Duplex } from 'node:stream';

import { ForbiddenError } from './forbidden.ts';
import { SilentError } from './silent.ts';

// value: the sign of life of a connection: how often it is asked and looked for, in milliseconds, how many looks in a
// row may find none before the far end is held as gone, the clock that tells a look that came late, and what brings the
// next look, answering how to call it off.
export type Pulse = {
    readonly every: number;
    readonly most: number;
    readonly next: (look: () => void, ms: number) => () => void;
    readonly now: () => number;
};

function later(look: () => void, ms: number): () => void {
    const timer = setTimeout(look, ms);
    return () => {
        clearTimeout(timer);
    };
}

// value: a look each 5 s and eight of them: a far end that says nothing is gone 35 to 40 s after its last byte, with
// seven signs of life asked of it meanwhile.
export const usual: Pulse = { every: 5000, most: 8, next: later, now: Date.now };

// value: a count never reached: ssh's server refuses an endless one, and counts three in its place.
const uncounted = Number.MAX_SAFE_INTEGER;

// value: ssh asks the signs of life and never counts them, since it would count the time this Mac slept.
export function asking({ every }: Pulse) {
    return { keepaliveCountMax: uncounted, keepaliveInterval: every };
}

// invariant: a connection whose far end is gone without closing is ended here, once for whoever crosses it, and a
// living one never is. Life is any byte that comes in, and sshd answers the sign of life itself, whatever its command
// does; it is also what waits to go out growing shorter, as on a slow line full of a big copy, whose sign of life waits
// behind it. Looks are counted, never time: one that comes later than twice its time says this Mac slept, or was too
// busy to look, so the far end is asked anew from there.
export class Life {
    readonly #far: string;
    readonly #pulse: Pulse;
    readonly #stream: Duplex;
    #at: number;
    #looks = 0;
    #off: (() => void) | undefined;
    #queued = 0;
    #why: Error | undefined;

    constructor(stream: Duplex, far: string, pulse: Pulse) {
        this.#far = far;
        this.#pulse = pulse;
        this.#stream = stream;
        this.#at = pulse.now();
        const heard = (): void => {
            this.#looks = 0;
        };
        stream.on('data', heard);
        stream.once('error', (error) => {
            if (error instanceof ForbiddenError) {
                this.#why = error;
            }
        });
        stream.once('close', () => {
            this.#off?.();
            stream.off('data', heard);
        });
        if (!stream.destroyed) {
            this.#next();
        }
    }

    // value: why the connection was ended here, none while its far end lives or when something else ended it.
    why(): Error | undefined {
        return this.#why;
    }

    // invariant: a connection this Mac is done with is over, whether or not its far end ever ends its own side.
    leave(): void {
        this.#off?.();
        this.#off = this.#pulse.next(() => {
            this.#stream.destroy();
        }, this.#pulse.every);
    }

    #next(): void {
        this.#off = this.#pulse.next(() => {
            this.#look();
        }, this.#pulse.every);
    }

    #look(): void {
        const { every, most, now } = this.#pulse;
        const at = now();
        const late = at - this.#at > every * 2;
        const queued = this.#stream.writableLength;
        const moved = queued < this.#queued;
        this.#at = at;
        this.#queued = queued;
        this.#looks = late || moved ? 0 : this.#looks + 1;
        if (this.#looks < most) {
            this.#next();
            return;
        }
        this.#why = new SilentError(this.#far, every * most);
        this.#stream.destroy();
    }
}
