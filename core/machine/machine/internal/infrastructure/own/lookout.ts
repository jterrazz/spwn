import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { paused } from './said.ts';

// value: how often the files of the guests are looked at while somebody follows them, in milliseconds.
const pace = 2000;

// value: one look at the files that say who is there and who runs, starting no program; none when they cannot say it.
type Read = (context: Context) => Promise<string | undefined>;

// value: what sees a guest change outside Spwn, for every watch and every kept list at once.
// invariant: one look at a time, and one loop whoever follows. The last to leave ends it: no timer, no look.
export class Lookout {
    readonly #changed: () => void;
    readonly #followers = new Set<() => void>();
    // value: the loop that runs, and any that still ends its last look: each leaves once it has.
    readonly #loops = new Map<Context, Promise<void>>();
    readonly #pause: typeof paused;
    readonly #read: Read;
    #end: (() => void) | undefined;
    #last: string | undefined;

    constructor(read: Read, changed: () => void, pause = paused) {
        this.#read = read;
        this.#changed = changed;
        this.#pause = pause;
    }

    // value: whether the last look could tell; when not, who follows reads the list more often itself.
    readonly tells = (): boolean => this.#last !== undefined;

    readonly follow = (changed: () => void): (() => void) => {
        const follower = (): void => {
            changed();
        };
        this.#followers.add(follower);
        if (this.#end === undefined) {
            const [context, cancel] = withCancel(background());
            this.#end = cancel;
            this.#loops.set(context, this.#looking(context));
        }
        return () => {
            this.#followers.delete(follower);
            if (this.#followers.size === 0) {
                this.#end?.();
                this.#end = undefined;
                this.#last = undefined;
            }
        };
    };

    async #looking(context: Context): Promise<void> {
        let before = await this.#look(context);
        while (await this.#pause(context, pace)) {
            const now = await this.#look(context);
            if (!context.signal.aborted && now !== before) {
                before = now;
                this.#changed();
                for (const follower of this.#followers) {
                    follower();
                }
            }
        }
        this.#loops.delete(context);
    }

    // invariant: a look that fails tells nothing, and never ends the loop: the lists still read at their own pace.
    async #look(context: Context): Promise<string | undefined> {
        const seen = await this.#read(context).catch(() => undefined);
        if (!context.signal.aborted) {
            this.#last = seen;
        }
        return seen;
    }
}
