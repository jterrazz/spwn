import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { aborted } from './bounded.ts';
import { unended } from './registry.ts';
import type { Operations } from './registry.ts';

// value: the call that fetches an image, whose operation every make of that absent image follows.
export const fetchCall = 'images.update';

// value: the end of the operation of that id, whatever it ended on.
async function ending(registry: Operations, id: string): Promise<void> {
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
}

// invariant: one fetch per image at a time, shared (LONG-ACTIONS section 3.3, plan amendment 174): a make of an absent
// image follows the fetch of it that runs, the owner's own among them, or starts one, an operation of the engine's
// context that no make's end cancels; every make asked while it runs follows that one, never a second. What the fetch
// ended on is the make's to read, from the image it finds or does not; a make cancelled while it follows ends, and the
// fetch goes on.
export class Fetches {
    readonly #asked: {
        readonly engine: Context;
        readonly registry: Operations | undefined;
        readonly update: () => Handler | undefined;
    };
    readonly #held = new Map<string, Promise<void>>();

    constructor(asked: {
        readonly engine: Context;
        readonly registry: Operations | undefined;
        readonly update: () => Handler | undefined;
    }) {
        this.#asked = asked;
    }

    async followed(image: string, name: string, signal: AbortSignal | undefined): Promise<void> {
        const shared = this.#held.get(image) ?? this.#begun(image);
        await (signal === undefined ? shared : Promise.race([shared, aborted(signal)]));
        if (signal?.aborted === true) {
            throw cancelledOperation.of(name);
        }
    }

    // invariant: the fetch is held under its image before this returns to its first wait, so every make asked after it
    // follows it, and let go once it ended.
    async #begun(image: string): Promise<void> {
        const ran = this.#ran(image);
        const held: { kept?: Promise<void> } = {};
        const forgotten = async (): Promise<void> => {
            await ran;
            if (this.#held.get(image) === held.kept) {
                this.#held.delete(image);
            }
        };
        held.kept = forgotten();
        this.#held.set(image, held.kept);
        await held.kept;
    }

    async #ran(image: string): Promise<void> {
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
            await (running === undefined || registry === undefined
                ? update()?.invoke(engine, JSON.stringify({ image }))
                : ending(registry, running.id));
        } catch {
            return;
        }
    }
}
