import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Left } from '@spwn/core/kernel/call/stopped';
import { operatingOn } from '@spwn/core/kernel/command/operation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf, notFound } from '@spwn/core/kernel/failure/failure';

import { aborted, within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { unended } from './registry.ts';
import type { Operation, Operations } from './registry.ts';

// value: the call that fetches an image, whose operation every make of that absent image follows.
export const fetchCall = 'images.update';

// value: the read that says whether the engine knows an image by that name, a fetched one or one of the Library.
export const knownCall = 'images.show';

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

// value: the id of an operation as its engine tells it.
function idOf(operation: unknown): string {
    const id: unknown =
        typeof operation === 'object' && operation !== null
            ? Reflect.get(operation, 'id')
            : undefined;
    return typeof id === 'string' ? id : '';
}

// value: a fetch a make started, by the id of its operation, and the makes that wait for it, by their tokens.
type Own = { readonly id: string; readonly makes: Set<string> };

// value: a make that waits for its image: the fetch it follows, none before one runs, `asked` for one its owner asked,
// and what is left of it once the make let it go.
type Follower = {
    follows?: 'asked' | Own;
    readonly image: string;
    left?: Promise<Left | undefined>;
};

// value: what a make asks of the fetches: its call, its token, and what cancels it.
type Following = {
    readonly name: string;
    readonly signal: AbortSignal | undefined;
    readonly token: string;
};

// value: what the fetches ask of the engine: its context, its registry, the grace a fetch told to end is waited for,
// and the calls that show and fetch an image.
type Asked = {
    readonly bound?: Bound | undefined;
    readonly engine: Context;
    readonly registry: Operations | undefined;
    readonly show: () => Handler | undefined;
    readonly update: () => Handler | undefined;
};

// invariant: one fetch per image at a time, shared (LONG-ACTIONS section 3.3, plan amendment 174): a make of an absent
// image follows the fetch of it that runs, the owner's own among them, or starts one, an operation of the engine's
// context; every make asked while it runs follows that one, never a second. What the fetch ended on is the make's to
// read: the image it finds or does not, and why the fetch failed, answered as the cause of a make that finds none.
// invariant: a make cancelled while it follows ends, and the fetch a make started ends with the last make that waits
// for it, by the cancel of its own operation, which ends the one program it holds. One another make waits for, or one
// its owner asked, goes on.
export class Fetches {
    readonly #asked: Asked;
    readonly #followers = new Map<string, Follower>();
    readonly #own = new Map<string, Own>();

    constructor(asked: Asked) {
        this.#asked = asked;
    }

    async followed(image: string, { name, signal, token }: Following): Promise<unknown> {
        const one: Follower = { image };
        this.#followers.set(token, one);
        const shared = this.#ran(one, token, signal);
        try {
            const ended = await (signal === undefined
                ? shared
                : Promise.race([shared, aborted(signal)]));
            if (signal?.aborted === true) {
                one.left ??= this.#let(one, token);
                throw cancelledOperation.of(name);
            }
            return ended;
        } finally {
            if (one.left === undefined) {
                this.#forgotten(token, one);
            }
        }
    }

    // value: the fetch that goes on once the make of that token let it go: none for a make that waits for none.
    async left(token: string): Promise<Left | undefined> {
        const one = this.#followers.get(token);
        if (one === undefined) {
            return undefined;
        }
        one.left ??= this.#let(one, token);
        return await one.left;
    }

    #forgotten(token: string, one: Follower): void {
        if (typeof one.follows === 'object') {
            one.follows.makes.delete(token);
        }
        this.#followers.delete(token);
    }

    // value: the fetch of an image that goes on without a make that never began one, none when none runs.
    #unjoined(image: string): Left | undefined {
        const running = this.#running(image);
        if (running === undefined) {
            return undefined;
        }
        if (running.state === 'cancelling') {
            return { image, why: 'ending' };
        }
        return { image, why: this.#own.get(image)?.id === running.id ? 'awaited' : 'asked' };
    }

    async #let(one: Follower, token: string): Promise<Left | undefined> {
        try {
            return await this.#ended(one, token);
        } finally {
            this.#forgotten(token, one);
        }
    }

    async #ended({ follows, image }: Follower, token: string): Promise<Left | undefined> {
        const { bound, engine, registry } = this.#asked;
        if (registry === undefined || engine.signal.aborted) {
            return undefined;
        }
        if (typeof follows !== 'object') {
            return this.#unjoined(image);
        }
        follows.makes.delete(token);
        if (follows.makes.size > 0) {
            return { image, why: 'awaited' };
        }
        const now = registry.list().find((one) => one.id === follows.id);
        if (now === undefined || !unended.has(now.state)) {
            return undefined;
        }
        if (now.state !== 'cancelling') {
            registry.cancel(now.id);
        }
        return (await within(ending(registry, now.id), bound))
            ? undefined
            : { image, why: 'ending' };
    }

    // invariant: an image no call of this engine knows is fetched by nobody: the make that asked it refuses it as no
    // image, once, and no operation of a fetch is begun for it (LA-L8 F1). One the engine cannot read is fetched, and
    // what the fetch ends on says why.
    async #unknown(image: string): Promise<boolean> {
        const { engine, show } = this.#asked;
        try {
            await show()?.invoke(engine, JSON.stringify({ image }));
        } catch (error) {
            return failureOf(error)?.mode.type === notFound;
        }
        return false;
    }

    // value: the operation of the fetch of an image that runs now, none when none does.
    #running(image: string): Operation | undefined {
        return this.#asked.registry
            ?.list()
            .find(
                (one) =>
                    one.call === fetchCall &&
                    one.target.kind === 'image' &&
                    one.target.name === image &&
                    unended.has(one.state),
            );
    }

    async #ceased(image: string): Promise<void> {
        const { registry } = this.#asked;
        const running = this.#running(image);
        if (registry !== undefined && running !== undefined) {
            await ending(registry, running.id);
        }
    }

    // value: a make that follows the fetch of that id: one a make started counts it, one its owner asked does not.
    #joined(one: Follower, token: string, id: string): void {
        const own = this.#own.get(one.image);
        if (own?.id === id) {
            own.makes.add(token);
            one.follows = own;
        } else {
            one.follows = 'asked';
        }
    }

    // invariant: the registry is the one place a fetch is found: the fetch a make starts is registered as the
    // operation of its image before the make waits for it, so every make after it finds it there. An engine that
    // serves no fetch says so as the fetch's failure, never as a fetch that ended well (LA-L8 F1). A make cancelled
    // before a fetch runs starts none, and one asked while a fetch is told to end waits for that end and starts another.
    async #ran(one: Follower, token: string, signal: AbortSignal | undefined): Promise<unknown> {
        const { image } = one;
        const { engine, registry, update } = this.#asked;
        if (await this.#unknown(image)) {
            return undefined;
        }
        try {
            while (this.#running(image)?.state === 'cancelling') {
                await this.#ceased(image);
            }
            if (signal?.aborted === true) {
                return undefined;
            }
            const running = this.#running(image);
            if (running !== undefined && registry !== undefined) {
                this.#joined(one, token, running.id);
                return await ending(registry, running.id);
            }
            const fetching = update();
            if (fetching === undefined) {
                return new Error(
                    `${fetchCall} is no call of this engine, so ${image} was not fetched`,
                );
            }
            const told = operatingOn(engine, (operation) => {
                if (one.follows === undefined) {
                    one.follows = { id: idOf(operation), makes: new Set([token]) };
                    this.#own.set(image, one.follows);
                }
            });
            await fetching.invoke(told, JSON.stringify({ image }));
        } catch (error) {
            return error;
        }
        return undefined;
    }
}
