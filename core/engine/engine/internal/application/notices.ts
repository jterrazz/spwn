import { ask, bindWatch } from '../../../../kernel/call/call.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import { background, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refused } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { list } from '../../../findings/contract/findings.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import { actEnded, macAnswers, newNeed, noticesOf } from '../../contract/notices.ts';
import type { Notice } from '../../contract/notices.ts';

// value: how long an act runs, in milliseconds, before the engine tells its end: a shorter one ends while the owner
// still looks.
export const long = 30_000;

// value: how often, in milliseconds, a watch of the notices reads the needs again, beside the reading after each act
// that ended.
export const every = 300_000;

// value: the most bytes of a need's words a notice carries.
const said = 240;

// value: how many notices a watch holds before it reads them; past that, neither an act that ends nor a reading of
// the needs ever waits on a watch.
const held = 16;

function lasted(took: number): string {
    return took < 60_000
        ? `${String(Math.trunc(took / 1000))} s`
        : `${String(Math.trunc(took / 60_000))} min`;
}

// invariant: an act that ended is told when it ran `long` or longer, in declared words alone: the name of its call,
// how it ended and the code of its failure, never its input, its answer or the sentence of its failure, so nothing it
// was handed reaches a notification. A shorter act is not told.
export function told(name: string, took: number, error: unknown): Notice | undefined {
    if (took < long) {
        return undefined;
    }
    let ended = 'is done';
    if (error !== undefined) {
        const known = from(error);
        ended =
            known.mode.type === refused
                ? `was refused: ${kept(known.mode.code)}`
                : `failed: ${kept(known.mode.code)}`;
    }
    return {
        body: `${name} ${ended}, after ${lasted(took)}`,
        kind: actEnded,
        title: 'A long act ended',
    };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: whether a byte of UTF-8 continues a character, so a cut before it would split one.
function continued(byte: number): boolean {
    return byte >= 0x80 && byte < 0xc0;
}

// invariant: a need's words carry no control character, each told as a space, so no escape, return or bell of a
// machine's words reaches the owner's notification; they pass the screen of secrets and are cut to `said` bytes, on a
// whole character, before a notice carries them.
function toldNeed(need: Need): Notice {
    let body = kept(`${need.machine}: ${need.says}`.replaceAll(/\p{Cc}/gu, ' '));
    const bytes = encoder.encode(body);
    if (bytes.length > said) {
        let cut = said;
        while (cut > 0 && continued(bytes[cut] ?? 0)) {
            cut -= 1;
        }
        body = `${decoder.decode(bytes.slice(0, cut))}…`;
    }
    return { body, kind: newNeed, title: 'Spwn needs you' };
}

// value: one watch of the notices: what it holds unread, what wakes it, and the ids of the needs at the last reading
// it took part in, none before its first.
type Watch = { known?: ReadonlySet<string>; told: Notice[]; wake: (() => void) | undefined };

function tell(watch: Watch, notice: Notice): void {
    if (watch.told.length < held) {
        watch.told.push(notice);
        watch.wake?.();
    }
}

// value: the one reader of the needs while a watch is open: whether it was asked to read again, what wakes it, whether
// it was stopped, what cancels the reading it is in, and its end, which the last watch to close awaits.
type Reader = {
    again: boolean;
    readonly cancel: () => void;
    done: Promise<void>;
    stopped: boolean;
    wake: (() => void) | undefined;
};

// value: what the engine tells the owner, to every watch of `engine.notices`: the acts that ran long as they end, and
// the needs that were not there when the last reading was made.
export class Notices {
    readonly #needs: ((context: Context) => Promise<readonly Need[]>) | undefined;
    readonly #every: number;
    readonly #watching = new Set<Watch>();
    #reader: Reader | undefined;

    constructor(given: {
        readonly every?: number;
        readonly needs?: (context: Context) => Promise<readonly Need[]>;
    }) {
        this.#needs = given.needs;
        this.#every = given.every ?? every;
    }

    // value: what the engine hands the notices of every act that ended: the name of its call, how long it ran in
    // milliseconds, and what it ended on, none when it answered. It never waits on a watch: a watch that holds `held`
    // notices unread loses the next.
    ended(name: string, took: number, error: unknown): void {
        const notice = told(name, took, error);
        if (notice !== undefined) {
            this.tell(notice);
        }
        this.#again();
    }

    // value: what a part of the engine tells the owner, to every watch, as it is handed. It never waits on a watch.
    tell(notice: Notice): void {
        for (const watch of this.#watching) {
            tell(watch, notice);
        }
    }

    // invariant: a watch answers until it is ended, and never fails: a reading of the needs that fails tells nothing
    // and keeps the ids each watch knew, so a need is never told twice for a reading that failed between.
    async watch(context: Context, each: (notice: Notice) => void): Promise<void> {
        const watch = this.#open();
        const stop = (): void => watch.wake?.();
        context.signal.addEventListener('abort', stop, { once: true });
        try {
            while (!context.signal.aborted) {
                const next = watch.told.shift();
                if (next === undefined) {
                    await new Promise<void>((resolve) => {
                        watch.wake = resolve;
                    });
                    watch.wake = undefined;
                } else {
                    each(next);
                }
            }
        } finally {
            context.signal.removeEventListener('abort', stop);
            await this.#close(watch);
        }
    }

    #again(): void {
        if (this.#reader !== undefined) {
            this.#reader.again = true;
            this.#reader.wake?.();
        }
    }

    // invariant: the needs are read by one reader for every watch, so as many windows as watch cost one reading per
    // tick and per act that ended. It runs while one watch at least is open, and reads at once as it starts and as a
    // watch opens, which is that watch's first reading.
    #open(): Watch {
        const opened: Watch = { told: [], wake: undefined };
        this.#watching.add(opened);
        if (this.#needs === undefined) {
            return opened;
        }
        if (this.#reader === undefined) {
            const [context, cancel] = withReading();
            const reader: Reader = {
                again: false,
                cancel,
                done: Promise.resolve(),
                stopped: false,
                wake: undefined,
            };
            this.#reader = reader;
            reader.done = this.#read(reader, context, this.#needs);
        } else {
            this.#again();
        }
        return opened;
    }

    // invariant: the last watch to close stops the reader, cancels the reading it is in, and waits for its end, so no
    // reading outlives every watch.
    async #close(closed: Watch): Promise<void> {
        this.#watching.delete(closed);
        const reader = this.#reader;
        if (this.#watching.size === 0 && reader !== undefined) {
            reader.stopped = true;
            reader.cancel();
            reader.wake?.();
            this.#reader = undefined;
            await reader.done;
        }
    }

    async #read(
        reader: Reader,
        context: Context,
        needs: (context: Context) => Promise<readonly Need[]>,
    ): Promise<void> {
        while (!reader.stopped) {
            reader.again = false;
            await this.#reading(context, needs);
            if (!reader.again && !reader.stopped) {
                await new Promise<void>((resolve) => {
                    const timer = setTimeout(resolve, this.#every);
                    reader.wake = () => {
                        clearTimeout(timer);
                        resolve();
                    };
                });
                reader.wake = undefined;
            }
        }
    }

    async #reading(
        context: Context,
        needs: (context: Context) => Promise<readonly Need[]>,
    ): Promise<void> {
        let listed: readonly Need[];
        try {
            listed = await cancellable(context, needs(context));
        } catch {
            return;
        }
        const ids = new Set(listed.map((need) => need.id));
        for (const watch of this.#watching) {
            const { known } = watch;
            if (known !== undefined) {
                for (const need of listed.filter((one) => !known.has(one.id))) {
                    tell(watch, toldNeed(need));
                }
            }
            watch.known = ids;
        }
    }
}

// invariant: the notices read the needs as any brick asks another, every need not cleared at this Mac, and answer
// `engine.notices` to every watch; what the process hands of every act that ended is told through the same notices.
export function composeNotices(peers: Router): {
    readonly calls: readonly Handler[];
    readonly ended: (name: string, took: number, error: unknown) => void;
    readonly tell: (title: string, body: string) => void;
} {
    const notices = new Notices({
        needs: async (context) => {
            const listed = await ask(context, peers, list, { all: '' });
            return listed.needs;
        },
    });
    return {
        calls: [
            bindWatch(noticesOf, async (context, _input, each) => {
                await notices.watch(context, each);
            }),
        ],
        ended: (name, took, error) => {
            notices.ended(name, took, error);
        },
        tell: (title, body) => {
            notices.tell({ body, kind: macAnswers, title });
        },
    };
}

// invariant: a reading ends as its context is cancelled, whether the needs answered or not, so the last watch to close
// never waits on a reading that never answers; what the needs answer later is read by nothing.
async function cancellable<T>(context: Context, reading: Promise<T>): Promise<T> {
    const cancelled = Promise.withResolvers<never>();
    const stop = (): void => {
        cancelled.reject(new Error('the reading of the needs was cancelled'));
    };
    if (context.signal.aborted) {
        stop();
    }
    context.signal.addEventListener('abort', stop, { once: true });
    try {
        return await Promise.race([reading, cancelled.promise]);
    } finally {
        context.signal.removeEventListener('abort', stop);
    }
}

// value: the context the one reader reads the needs in, which no watch's end cancels.
function withReading(): readonly [Context, () => void] {
    return withCancel(background());
}
