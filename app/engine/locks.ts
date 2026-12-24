import { guest, steps } from './held.ts';
import type { Key } from './held.ts';

// value: the call that holds a key of the table, and the moment it took it.
export type Holder = { readonly name: string; readonly since: number };

// value: what holds one key of the table: the call that holds it exclusive, or the calls that share it.
type Hands = { readonly shared: Holder[]; sole: Holder | undefined };

// value: a call waiting for its keys: the keys, who asks, and what lets it go once it holds them all.
type Waiter = {
    gone: boolean;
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

// value: the engine's lock table (plan amendment 160, JUDGEMENT-2026-12-05 section 1.4): a call takes every key it
// names at once, in the order it asked, and holds them until it frees them.
// invariant: a key is held exclusive by one call, or shared by any number; a call is let go only once every key it
// names is free for it and no call that asked before it still waits for one of them in a way it would cross, so a
// waiting exclusive is never overtaken and no call holds a key while it waits for another, but one: a call that lent
// one of its keys takes it back first, before every call that waits, so it waits only for those that hold it now. An act of
// a Machinefile that waits for its machine keeps its place for that machine alone (`#kept`).
export class Locks {
    readonly #keys = new Map<string, Hands>();
    #waiting: Waiter[] = [];

    sole(name: string): Holder | undefined {
        return this.#keys.get(name)?.sole;
    }

    async asked(keys: readonly Key[], holder: Holder, first = false): Promise<void> {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const waiter = {
            gone: false,
            grant: () => {
                resolve(undefined);
            },
            holder,
            keys,
        };
        this.#waiting = first ? [waiter, ...this.#waiting] : [...this.#waiting, waiter];
        this.#let();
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

    // invariant: a call that stops waiting keeps its place until its keys would be its own, then takes nothing, so no
    // call asked after it passes it; one already let go frees what it took.
    left(keys: readonly Key[], holder: Holder): void {
        const waiting = this.#waiting.find((one) => one.holder === holder);
        if (waiting === undefined) {
            this.free(keys, holder);
            return;
        }
        waiting.gone = true;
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

    // value: the call that holds a key named in a way the asker crosses, for a refusal to name.
    blocking(keys: readonly Key[]): Holder | undefined {
        for (const key of keys) {
            const hands = this.#keys.get(key.name);
            const holder = hands?.sole ?? (key.shared ? undefined : hands?.shared[0]);
            if (holder !== undefined) {
                return holder;
            }
        }
        return undefined;
    }

    #fits(key: Key): boolean {
        const hands = this.#keys.get(key.name);
        if (hands === undefined) {
            return true;
        }
        return hands.sole === undefined && (key.shared || hands.shared.length === 0);
    }

    // invariant: an act that shares the steps, whose machine another act holds, keeps its place for that machine alone,
    // so an act on another machine passes it; once the machine is free, none passes it for any key.
    #kept({ keys }: Waiter): readonly Key[] {
        const held = keys.filter((key) => key.name.startsWith(guest('')) && !this.#fits(key));
        const files = keys.some((key) => key.name === steps && key.shared);
        return files && held.length > 0 ? held : keys;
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
                if (!one.gone) {
                    this.#take(one.keys, one.holder);
                    one.grant();
                }
            } else {
                still.push(one);
            }
        }
        this.#waiting = still;
    }
}
