import { steps, turn } from './keys.ts';
import type { Key } from './keys.ts';

// value: the call that holds a key of the table, its label where it has one, and the moment it took it. `says` is an act
// in words, empty where none are known of it; a work of the engine's own has none, its name being words. `gives` is
// asked of such a work by whoever waits for it: it answers whether it lets go now.
export type Holder = {
    readonly gives?: (() => boolean) | undefined;
    readonly label?: string;
    readonly name: string;
    readonly says?: string;
    readonly since: number;
};

// value: a call that holds a key another waits for, and the name of that key.
export type Blocking = { readonly holder: Holder; readonly key: string };

// value: what holds one key of the table: the call that holds it exclusive, or the calls that share it.
type Hands = { readonly shared: Holder[]; sole: Holder | undefined };

// value: a call waiting for its keys: the keys, who asks, and what lets it go once it holds them all.
type Waiter = {
    readonly grant: () => void;
    readonly holder: Holder;
    readonly keys: readonly Key[];
};

// invariant: two calls cross when they name one key and either takes it exclusive.
function crosses(before: readonly Key[], after: readonly Key[]): boolean {
    return before.some((one) =>
        after.some((other) => one.name === other.name && !(one.shared && other.shared)),
    );
}

// value: the engine's lock table: a call takes every key it names at once, in the order it asked, and holds them until
// it frees them.
// invariant: a key is held exclusive by one call, or shared by any number; a call is let go only once every key it
// names is free for it and no call that asked before it still waits for one of them in a way it would cross, so a
// waiting exclusive is never overtaken and no call holds a key while it waits for another, but one: a call that lent
// one of its keys takes it back first, before every call that waits, so it waits only for those that hold it now. An act
// that waits for a long key keeps its place for that key, never for the turn behind it (`#kept`).
export class Locks {
    readonly #keys = new Map<string, Hands>();
    #waiting: Waiter[] = [];

    sole(name: string): Holder | undefined {
        return this.#keys.get(name)?.sole;
    }

    async asked(keys: readonly Key[], holder: Holder, first = false): Promise<void> {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const waiter = {
            grant: () => {
                resolve(undefined);
            },
            holder,
            keys,
        };
        this.#waiting = first ? [waiter, ...this.#waiting] : [...this.#waiting, waiter];
        this.#let();
        for (const one of this.waits(holder) ? this.#holding(keys) : []) {
            one.gives?.();
        }
        await promise;
    }

    // invariant: a call that may not wait takes every key it names when each is free for it and no call waits for one
    // in a way it would cross, and says whether it took them; otherwise it takes nothing.
    tried(keys: readonly Key[], holder: Holder): boolean {
        const waits = this.#waiting.some((one) => crosses(this.#kept(one), keys));
        if (waits || !keys.every((key) => this.#fits(key))) {
            return false;
        }
        this.#take(keys, holder);
        return true;
    }

    // invariant: a call that stops waiting leaves its place at once, so it holds back no call asked after it and is
    // never let go later; one already let go frees what it took.
    left(keys: readonly Key[], holder: Holder): void {
        const still = this.#waiting.filter((one) => one.holder !== holder);
        if (still.length === this.#waiting.length) {
            this.free(keys, holder);
            return;
        }
        this.#waiting = still;
        this.#let();
    }

    free(keys: readonly Key[], holder: Holder): void {
        for (const key of keys) {
            const hands = this.#keys.get(key.name);
            if (hands === undefined) {
                continue;
            }
            if (key.shared) {
                hands.shared.splice(hands.shared.indexOf(holder), 1);
            } else if (hands.sole === holder) {
                hands.sole = undefined;
            }
            if (hands.sole === undefined && hands.shared.length === 0) {
                this.#keys.delete(key.name);
            }
        }
        this.#let();
    }

    // value: whether a call that asked for its keys still waits for them.
    waits(holder: Holder): boolean {
        return this.#waiting.some((one) => one.holder === holder);
    }

    // value: the call that holds a key named in a way the asker crosses, and that key, for a refusal to name.
    blocking(keys: readonly Key[]): Blocking | undefined {
        for (const key of keys) {
            const hands = this.#keys.get(key.name);
            const holder = hands?.sole ?? (key.shared ? undefined : hands?.shared[0]);
            if (holder !== undefined) {
                return { holder, key: key.name };
            }
        }
        return undefined;
    }

    // value: what a call that asked for its keys waits for: a call that holds one, else one that waits before it for
    // what it names; none when it waits for nothing, or only for a work that lets go now.
    ahead(keys: readonly Key[], holder: Holder): Holder | undefined {
        const at = this.#waiting.findIndex((one) => one.holder === holder);
        const before = this.#waiting.slice(0, Math.max(at, 0));
        return at === -1
            ? undefined
            : (this.#holding(keys).find((one) => one.gives?.() !== true) ??
                  before.find((one) => crosses(this.#kept(one), keys))?.holder);
    }

    // value: every call that holds a key named in a way the asker crosses.
    #holding(keys: readonly Key[]): readonly Holder[] {
        return keys.flatMap((key) => {
            const hands = this.#keys.get(key.name);
            return [
                ...(hands?.sole === undefined ? [] : [hands.sole]),
                ...(key.shared ? [] : (hands?.shared ?? [])),
            ];
        });
    }

    #fits(key: Key): boolean {
        const hands = this.#keys.get(key.name);
        if (hands === undefined) {
            return true;
        }
        return hands.sole === undefined && (key.shared || hands.shared.length === 0);
    }

    // invariant: the turn and the steps are what every machine shares, so none waits behind an act that waits for
    // something else: one whose machine, image or place another act holds keeps its place for that alone, and one that
    // waits for the steps of every machine to end keeps none for the turn. Once what it waits for is free, none passes
    // it for any key.
    #kept({ keys }: Waiter): readonly Key[] {
        const own = keys.filter((key) => key.name !== turn && key.name !== steps);
        if (own.length === keys.length) {
            return keys;
        }
        const held = own.filter((key) => !this.#fits(key));
        if (held.length > 0) {
            return held;
        }
        return keys.some((key) => key.name === steps && !key.shared && !this.#fits(key))
            ? own
            : keys;
    }

    #take(keys: readonly Key[], holder: Holder): void {
        for (const key of keys) {
            const hands = this.#keys.get(key.name) ?? { shared: [], sole: undefined };
            if (key.shared) {
                hands.shared.push(holder);
            } else {
                hands.sole = holder;
            }
            this.#keys.set(key.name, hands);
        }
    }

    // invariant: the waiting calls are let go in the order they asked, each once every key it names fits and no call
    // before it that still waits names one of them in a way it would cross.
    #let(): void {
        const still: Waiter[] = [];
        for (const one of this.#waiting) {
            const crossed = still.some((before) => crosses(this.#kept(before), one.keys));
            if (!crossed && one.keys.every((key) => this.#fits(key))) {
                this.#take(one.keys, one.holder);
                one.grant();
            } else {
                still.push(one);
            }
        }
        this.#waiting = still;
    }
}
