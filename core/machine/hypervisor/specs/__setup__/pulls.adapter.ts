import type { Pulled, Pulls } from '../../contract/pulls.ts';

// value: the images a fake technology keeps from a registry: the ones it fetched are Spwn's, one that was there before
// is nobody's it can tell. Each one freed is said as `free <source>`.
export class Kept implements Pulls {
    readonly #held = new Map<string, Pulled>();
    readonly #asked: string[];
    broken: Error | undefined;

    constructor(asked: string[]) {
        this.#asked = asked;
    }

    // value: an image pulled by hand, or by a program Spwn knows nothing of.
    before(source: string): this {
        this.#held.set(source, { ours: false, source, taken: 5000 });
        return this;
    }

    fetched(source: string): void {
        if (!this.#held.has(source)) {
            this.#held.set(source, { ours: true, source, taken: 5000 });
        }
    }

    sources(): readonly string[] {
        return [...this.#held.keys()].toSorted();
    }

    readonly list: Pulls['list'] = async () => {
        if (this.broken !== undefined) {
            throw this.broken;
        }
        return await Promise.resolve([...this.#held.values()]);
    };

    readonly free: Pulls['free'] = async (_context, source, unused) => {
        if (this.#held.get(source)?.ours !== true || !(await unused())) {
            return false;
        }
        this.#asked.push(`free ${source}`);
        return this.#held.delete(source);
    };
}
