import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { aborted } from './bounded.ts';
import { unended } from './registry.ts';
import type { Operations } from './registry.ts';

// value: the call that fetches an image, whose operation every make of that absent image follows.
export const fetchCall = 'images.update';

// value: the end of the operation of that id: none when it was done, else why it ended, by its state and its code.
async function ending(registry: Operations, id: string): Promise<unknown> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const unwatch = registry.watched((one) => {
        if (one.id === id && !unended.has(one.state)) {
            resolve(undefined);
        }
    });
    if (!unended.has(registry.find(id).state)) {
        resolve(undefined);
    }
    await promise;
    unwatch();
    const ended = registry.find(id);
    if (ended.state === 'done') {
        return undefined;
    }
    const code = ended.failure === undefined ? '' : ` (${ended.failure})`;
    return new Error(`${ended.label} ended ${ended.state}${code}`);
}

// invariant: one fetch per image at a time, shared (LONG-ACTIONS section 3.3, plan amendment 174): a make of an absent
// image follows the fetch of it that runs, the owner's own among them, or starts one, an operation of the engine's
// context that no make's end cancels; every make asked while it runs follows that one, never a second. What the fetch
// ended on is the make's to read: the image it finds or does not, and why the fetch failed, answered as the cause of a
// make that finds none; a make cancelled while it follows ends, and the fetch goes on.
export class Fetches {
    readonly #asked: {
        readonly engine: Context;
        readonly registry: Operations | undefined;
        readonly update: () => Handler | undefined;
    };
    constructor(asked: {
        readonly engine: Context;
        readonly registry: Operations | undefined;
        readonly update: () => Handler | undefined;
    }) {
        this.#asked = asked;
    }

    async followed(image: string, name: string, signal: AbortSignal | undefined): Promise<unknown> {
        const shared = this.#ran(image);
        const ended = await (signal === undefined
            ? shared
            : Promise.race([shared, aborted(signal)]));
        if (signal?.aborted === true) {
            throw cancelledOperation.of(name);
        }
        return ended;
    }

    // invariant: the registry is the one place a fetch is found: the fetch a make starts is registered as the
    // operation of its image before the make waits for it, so every make after it finds it there.
    async #ran(image: string): Promise<unknown> {
        const { engine, registry, update } = this.#asked;
        const running = registry
            ?.list()
            .find(
                (one) =>
                    one.call === fetchCall &&
                    one.target.kind === 'image' &&
                    one.target.name === image &&
                    unended.has(one.state),
            );
        try {
            if (running !== undefined && registry !== undefined) {
                return await ending(registry, running.id);
            }
            await update()?.invoke(engine, JSON.stringify({ image }));
        } catch (error) {
            return error;
        }
        return undefined;
    }
}
