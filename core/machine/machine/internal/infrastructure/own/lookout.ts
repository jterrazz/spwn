import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { paused } from './said.ts';

// value: how often the files of the guests are looked at while somebody follows them, in milliseconds.
const pace = 2000;

// value: one look at the files that say who is there and who runs, starting no program; none when they cannot say it.
type Read = (context: Context) => Promise<string | undefined>;

// value: whether what one look read is newer than an answer read until then; none says it never is.
type Newer = (seen: string, until: number) => boolean;

// value: what sees a guest change outside Spwn, for every watch and every kept list at once.
// invariant: one look at a time, and one loop whoever follows. The last to leave ends it: no timer, no look.
export class Lookout {
    readonly #changed: () => void;
    // value: who follows, each with what tells it at once of what changed before it came.
    readonly #followers = new Map<() => void, Promise<void>>();
    // value: the loop that runs, and any that still ends its last look: each leaves once it has.
    readonly #loops = new Map<Context, Promise<void>>();
    readonly #newer: Newer;
    readonly #pause: typeof paused;
    readonly #read: Read;
    #end: (() => void) | undefined;
    // value: the first look of the loop that runs, which whoever comes waits for.
    #first: Promise<unknown> = Promise.resolve();
    #last: string | undefined;

    constructor(
        read: Read,
        changed: () => void,
        { newer = () => false, pause = paused }: { newer?: Newer; pause?: typeof paused } = {},
    ) {
        this.#read = read;
        this.#changed = changed;
        this.#newer = newer;
        this.#pause = pause;
    }

    // value: whether the last look could tell; when not, who follows reads the list more often itself.
    readonly tells = (): boolean => this.#last !== undefined;

    // invariant: whoever comes with an answer read until `since` is told at once when the files say more than it: what
    // changed while nobody followed is never left for the next list to find.
    readonly follow = (changed: () => void, since?: number): (() => void) => {
        const follower = (): void => {
            changed();
        };
        if (this.#end === undefined) {
            const [context, cancel] = withCancel(background());
            this.#end = cancel;
            const first = this.#look(context);
            this.#first = first;
            this.#loops.set(context, this.#looking(context, first));
        }
        this.#followers.set(
            follower,
            since === undefined ? Promise.resolve() : this.#opened(follower, since),
        );
        return () => {
            this.#followers.delete(follower);
            if (this.#followers.size === 0) {
                this.#end?.();
                this.#end = undefined;
                this.#last = undefined;
            }
        };
    };

    async #opened(follower: () => void, since: number): Promise<void> {
        await this.#first;
        const seen = this.#last;
        if (seen !== undefined && this.#followers.has(follower) && this.#newer(seen, since)) {
            follower();
        }
    }

    async #looking(context: Context, first: Promise<string | undefined>): Promise<void> {
        let before = await first;
        while (await this.#pause(context, pace)) {
            const now = await this.#look(context);
            if (!context.signal.aborted && now !== before) {
                before = now;
                this.#changed();
                for (const follower of this.#followers.keys()) {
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
