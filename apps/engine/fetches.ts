import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import { underwayOf } from '@spwn/core/extension/display';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Left } from '@spwn/core/kernel/call/stopped';
import { operatingOn } from '@spwn/core/kernel/command/operation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf, notFound } from '@spwn/core/kernel/failure/failure';

import { aborted, within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { unended } from './registry.ts';
import type { Operation, Operations } from './registry.ts';
import { toldElsewhere } from './told.ts';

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

// value: the image a fetch is asked, by its input: none where it names none.
function imageOf(input: string): string {
    const asked: unknown = JSON.parse(input);
    const image: unknown =
        typeof asked === 'object' && asked !== null ? Reflect.get(asked, 'image') : undefined;
    return typeof image === 'string' ? image : '';
}

// value: a make that waits for its image: the fetch it follows, by the id of its operation, `own` for one a make
// started, none before one runs; and what is left of it once the make let it go.
type Follower = {
    follows?: { readonly id: string; readonly own: boolean };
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

// invariant: one fetch per image at a time, shared: a make of an absent image follows the fetch of it that runs, the
// owner's own among them, or starts one, an operation of the engine's context; every make asked while it runs follows
// that one, never a second. What the fetch ended on is the make's to read: the image it finds or does not, and why the
// fetch failed, answered as the cause of a make that finds none.
// invariant: a make cancelled while it follows ends, and the fetch a make started ends with the last make that waits
// for it, by the cancel of its own operation, which ends the one program it holds. One another make waits for, or one
// its owner asked, goes on, and so does one behind which its owner's own is queued.
export class Fetches {
    readonly #asked: Asked;
    readonly #followers = new Map<string, Follower>();
    readonly #owed = new Map<string, { readonly to: string; readonly took: number }>();

    constructor(asked: Asked) {
        this.#asked = asked;
    }

    async followed(image: string, { name, signal, token }: Following): Promise<unknown> {
        const one: Follower = { image };
        this.#followers.set(token, one);
        const shared = this.#ran(one, signal);
        try {
            const ended = await (signal === undefined
                ? shared
                : Promise.race([shared, aborted(signal)]));
            if (signal?.aborted === true) {
                one.left ??= this.#let(one, token);
                throw cancelledOperation.of(underwayOf(name, ''));
            }
            return ended;
        } finally {
            if (one.left === undefined) {
                this.#followers.delete(token);
            }
        }
    }

    // value: how long the fetch before the owner's own ran.
    owed(name: string, input: string): number {
        const owed = name === fetchCall ? this.#owed.get(imageOf(input)) : undefined;
        const state = owed && this.#asked.registry?.find(owed.to).state;
        return owed === undefined || state === undefined || !unended.has(state) ? 0 : owed.took;
    }

    // invariant: the fetch a make started tells nothing of its own end. Where the owner's own is queued behind it, that
    // one is owed its time, so the two tell once, at the end of the last; no other fetch of the image is.
    #owes(image: string, took: number): boolean {
        const queued = this.#fetches(image).find(({ state }) => state === 'queued');
        if (queued !== undefined) {
            this.#owed.set(image, { to: queued.id, took });
        }
        return true;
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

    async #let(one: Follower, token: string): Promise<Left | undefined> {
        try {
            return await this.#ended(one);
        } finally {
            this.#followers.delete(token);
        }
    }

    // value: whether a make waits for the fetch of that id that a make started, the one that lets it go aside.
    #awaited(id: string, but?: Follower): boolean {
        return [...this.#followers.values()].some(
            (one) =>
                one !== but &&
                one.left === undefined &&
                one.follows?.own === true &&
                one.follows.id === id,
        );
    }

    // value: why the fetch of an image goes on once a make lets it go, none for one that make alone began.
    #why(one: Follower, now: Operation, queued: readonly Operation[]): Left['why'] | undefined {
        const own = one.follows?.own === true && one.follows.id === now.id;
        if (now.state === 'cancelling') {
            return own ? undefined : 'ending';
        }
        if (this.#awaited(now.id, one)) {
            return 'awaited';
        }
        return !own || queued.some(({ state }) => state === 'queued') ? 'asked' : undefined;
    }

    async #ended(one: Follower): Promise<Left | undefined> {
        const { bound, engine, registry } = this.#asked;
        const { image } = one;
        const [now, ...queued] = this.#fetches(image);
        if (registry === undefined || engine.signal.aborted || now === undefined) {
            return undefined;
        }
        const why = this.#why(one, now, queued);
        if (why !== undefined) {
            return { image, why };
        }
        if (now.state !== 'cancelling') {
            registry.cancel(now.id);
        }
        return (await within(ending(registry, now.id), bound))
            ? undefined
            : { image, why: 'ending' };
    }

    // invariant: an image no call of this engine knows is fetched by nobody: the make that asked it refuses it as no
    // image, once, and no operation of a fetch is begun for it. One the engine cannot read is fetched, and what the
    // fetch ends on says why.
    async #unknown(image: string): Promise<boolean> {
        const { engine, show } = this.#asked;
        try {
            await show()?.invoke(engine, JSON.stringify({ image }));
        } catch (error) {
            return failureOf(error)?.mode.type === notFound;
        }
        return false;
    }

    // value: the operations of the fetches of an image that have not ended: the one that runs, then those queued behind.
    #fetches(image: string): readonly Operation[] {
        const all = (this.#asked.registry?.list() ?? []).filter(
            (one) =>
                one.call === fetchCall &&
                one.target.kind === 'image' &&
                one.target.name === image &&
                unended.has(one.state),
        );
        return all.toSorted(
            (one, other) => Number(one.state === 'queued') - Number(other.state === 'queued'),
        );
    }

    async #ceased(image: string): Promise<void> {
        const { registry } = this.#asked;
        const [running] = this.#fetches(image);
        if (registry !== undefined && running !== undefined) {
            await ending(registry, running.id);
        }
    }

    // invariant: the registry is the one place a fetch is found: the fetch a make starts is registered as the
    // operation of its image before the make waits for it, so every make after it finds it there. An engine that
    // serves no fetch says so as the fetch's failure, never as a fetch that ended well. A make cancelled before a fetch
    // runs starts none, and one asked while a fetch is told to end waits for that end and starts another.
    async #ran(one: Follower, signal: AbortSignal | undefined): Promise<unknown> {
        const { image } = one;
        const { engine, registry, update } = this.#asked;
        if (await this.#unknown(image)) {
            return undefined;
        }
        try {
            while (this.#fetches(image)[0]?.state === 'cancelling') {
                await this.#ceased(image);
            }
            if (signal?.aborted === true) {
                return undefined;
            }
            const [running] = this.#fetches(image);
            if (running !== undefined && registry !== undefined) {
                one.follows = { id: running.id, own: this.#awaited(running.id) };
                return await ending(registry, running.id);
            }
            const fetching = update();
            if (fetching === undefined) {
                return new Error(
                    `${fetchCall} is no call of this engine, so ${image} was not fetched`,
                );
            }
            const told = operatingOn(engine, (operation) => {
                one.follows ??= { id: idOf(operation), own: true };
            });
            const quiet = toldElsewhere(told, (took) => this.#owes(image, took));
            await fetching.invoke(quiet, JSON.stringify({ image }));
        } catch (error) {
            return error;
        }
        return undefined;
    }
}
