import type { Hearing, Pending } from '../../../application/fleet/read.ts';
import { request } from './deadline.ts';
import { instant } from './transport.ts';
import type { Request } from './transport.ts';
import { whileVisible } from './visible.ts';
import { breaking } from './watched.ts';
import type { Acts, Link, Told } from './watched.ts';

export const LINE_EVERY = 10_000;
export const TREE_EVERY = 60_000;

// value: the wait of a poll that keeps answering: a hung engine is said late after it and the slow notice.
const STEADY_EVERY = 30_000;

type Schedule = {
    readonly acts?: Acts;
    readonly every?: number | undefined;
    readonly at?: ((answer: unknown) => number) | undefined;
    readonly coming?: Hearing['coming'];
    readonly ready?: () => boolean;
    readonly report?: ((read: Pending) => void) | undefined;
    readonly poll?: boolean;
};

// invariant: an act wakes every watch that waits. A lost engine wakes only a poll resting on a good answer, so two polls
// invariant: never wake each other while it is away, and never one that was answered since the loss.
function hearing(
    link: Link,
    { acts, poll = false }: Schedule,
    watch: {
        readonly open: () => void;
        readonly rests: (lost: number) => boolean;
        readonly waits: () => boolean;
    },
): () => void {
    const off = acts?.heard(() => {
        if (watch.waits()) {
            watch.open();
        }
    });
    const mended = link.waits?.onBreak((lost) => {
        if (poll && watch.rests(lost)) {
            watch.open();
        }
    });
    return () => {
        off?.();
        mended?.();
    };
}

// invariant: the schedule starts after a reply or expiry, never while a request is outstanding.
// invariant: a one-time read retries absence only and rechecks its seat on every attempt.
// invariant: a good answer settles a poll at its steady wait, and a break or an expiry starts over.
export function watched(
    link: Link,
    asked: Request,
    heard: (told: Told) => void,
    options: Schedule = {},
): () => void {
    const { every, poll = false } = options;
    let finished = false;
    const breaks = breaking(poll ? 0 : 1);
    return whileVisible(link.visibility, () => {
        let wait: (() => void) | undefined;
        let hang: (() => void) | undefined;
        let pace = every;
        let rested: number | undefined;
        function open(): void {
            wait?.();
            wait = undefined;
            if (finished) {
                return;
            }
            hang = request(link, asked, answer, {
                ...options,
                ...(every === undefined ? {} : { resumeAfter }),
            });
        }
        function resumeAfter(): number {
            pace = every;
            return every ?? TREE_EVERY;
        }
        function answer(told: Told) {
            const broken = told.kind === 'absent' || (poll && told.kind === 'lost');
            let ms = pace;
            rested = broken ? undefined : instant(link.timer);
            if (broken) {
                ms = breaks.after(told.kind === 'absent');
                pace = every;
            } else {
                breaks.clear();
                pace &&= Math.max(STEADY_EVERY, pace);
            }
            if (ms === undefined) {
                finished = true;
            } else {
                wait = link.timer.after(ms, open);
            }
            heard(told);
        }
        open();
        const off = hearing(link, options, {
            open,
            rests: (lost) => rested !== undefined && rested <= lost && wait !== undefined,
            waits: () => wait !== undefined,
        });
        return () => {
            off();
            wait?.();
            hang?.();
        };
    });
}
