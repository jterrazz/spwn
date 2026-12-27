import type { Context } from '../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../kernel/confirmation/doing.ts';
import type { Image } from '../../contract/documents.ts';
import { fetching, update } from '../../contract/images.ts';

// value: the images this engine is fetching, or building for an update, now: the engine's own word of a fetch that
// runs.
export class Fetching {
    readonly #names = new Set<string>();

    // invariant: an image this engine is fetching is said `fetching`, whatever its store holds meanwhile, with no time
    // of a fetch; any other is said as read.
    shown(read: Image): Image {
        return this.#names.has(read.name)
            ? { name: read.name, system: read.system, source: read.source, state: fetching }
            : read;
    }

    // invariant: a name is held from before its fetch is asked to after it ended, done or failed. A fetch lasts, so it is
    // said as soon as its name is held, by an act that ends at once: whoever watches the images reads them again now, not
    // only once the fetch ended.
    async during<T>(context: Context, name: string, asked: () => Promise<T>): Promise<T> {
        this.#names.add(name);
        try {
            await doing(context, [update.name], async () => {
                await Promise.resolve();
            });
            return await asked();
        } finally {
            this.#names.delete(name);
        }
    }
}
