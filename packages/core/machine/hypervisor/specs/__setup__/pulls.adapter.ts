import type { Pulled, Pulls } from '../../contract/pulls.ts';
import type { Held } from './held.ts';

// value: the images a fake technology keeps from a registry: the ones it fetched are Spwn's, one that was there before
// is nobody's it can tell. Each one freed is said as `free <source>`.
export class Kept implements Pulls {
    readonly #held = new Map<string, Pulled>();
    readonly #asked: string[];
    readonly #guests: ReadonlyMap<string, Held>;
    // value: the guests whose disk cannot be read, and whether no disk of an image can be.
    readonly unread = new Set<string>();
    blind = false;
    broken: Error | undefined;

    constructor(asked: string[], guests: ReadonlyMap<string, Held>) {
        this.#asked = asked;
        this.#guests = guests;
    }

    // value: an image pulled by hand, or by a program Spwn knows nothing of.
    before(source: string): this {
        this.#held.set(source, { folder: `~/kept/${source}`, ours: false, source, taken: 5000 });
        return this;
    }

    fetched(source: string): void {
        if (!this.#held.has(source)) {
            this.#held.set(source, { folder: `~/kept/${source}`, ours: true, source, taken: 5000 });
        }
    }

    #sharing(source: string): readonly string[] {
        return [...this.#guests]
            .filter(([name, guest]) => guest.from === source || this.unread.has(name))
            .map(([name]) => name);
    }

    sources(): readonly string[] {
        return [...this.#held.keys()].toSorted();
    }

    readonly list: Pulls['list'] = async () => {
        if (this.broken !== undefined) {
            throw this.broken;
        }
        return await Promise.resolve(
            [...this.#held.values()].map((one) =>
                this.blind ? one : { ...one, guests: this.#sharing(one.source) },
            ),
        );
    };

    readonly free: Pulls['free'] = async (_context, source, unused) => {
        if (this.#held.get(source)?.ours !== true || !(await unused())) {
            return false;
        }
        this.#asked.push(`free ${source}`);
        return this.#held.delete(source);
    };
}
