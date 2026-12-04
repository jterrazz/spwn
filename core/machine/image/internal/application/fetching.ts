import type { Image } from '../../contract/documents.ts';
import { fetching } from '../../contract/images.ts';

// value: the images this engine is fetching, or building for an update, now: the engine's own word of a fetch that
// runs (plan amendment 146).
export class Fetching {
    readonly #names = new Set<string>();

    // invariant: an image this engine is fetching is said `fetching`, whatever its store holds meanwhile, with no time
    // of a fetch; any other is said as read.
    shown(read: Image): Image {
        return this.#names.has(read.name)
            ? { name: read.name, system: read.system, source: read.source, state: fetching }
            : read;
    }

    // invariant: a name is held from before its fetch is asked to after it ended, done or failed.
    async during<T>(name: string, asked: () => Promise<T>): Promise<T> {
        this.#names.add(name);
        try {
            return await asked();
        } finally {
            this.#names.delete(name);
        }
    }
}
