import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: one name's lock: whether a make holds it, and the makes that wait for it, in the order they came.
type Held = { holding: boolean; readonly waiting: (() => void)[] };

// value: the turn of a make that waits on a lock held, given when every make before it let it go; a context ended first
// leaves the queue at once and fails with why.
async function waited(context: Context, name: string, lock: Held): Promise<void> {
    const { promise, reject, resolve } = Promise.withResolvers<undefined>();
    const ended = (): void => {
        const at = lock.waiting.indexOf(granted);
        if (at !== -1) {
            lock.waiting.splice(at, 1);
        }
        reject(
            new Error(
                `tart clone ${name}: the make was ended while another make of the name held it`,
                { cause: context.signal.reason },
            ),
        );
    };
    function granted(): void {
        context.signal.removeEventListener('abort', ended);
        resolve(undefined);
    }
    if (context.signal.aborted) {
        ended();
    } else {
        lock.waiting.push(granted);
        context.signal.addEventListener('abort', ended, { once: true });
    }
    await promise;
}

// invariant: two makes of one name run one after the other, each from its first list to its last cleanup, so the
// second finds the first's guest and is refused as the name taken, and never deletes it. Nothing above serializes them,
// and one engine runs per account, so a lock of this process is enough: a process killed holds nothing. A make that
// waits watches its own context: ended while it waits, it leaves the queue at once, holds nothing and runs nothing, and
// the makes behind it keep their order.
export class Names {
    readonly #held = new Map<string, Held>();

    // value: the lock of the name, taken once every make before it let it go, and its letting go.
    async take(context: Context, name: string): Promise<() => void> {
        const lock = this.#held.get(name) ?? { holding: false, waiting: [] };
        this.#held.set(name, lock);
        if (lock.holding) {
            await waited(context, name, lock);
        }
        lock.holding = true;
        let given = false;
        return () => {
            if (!given) {
                given = true;
                this.#give(name, lock);
            }
        };
    }

    #give(name: string, lock: Held): void {
        const next = lock.waiting.shift();
        if (next !== undefined) {
            next();
            return;
        }
        lock.holding = false;
        if (this.#held.get(name) === lock) {
            this.#held.delete(name);
        }
    }
}
