import type { Hears } from '../../application/gateway/gateway.ts';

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
