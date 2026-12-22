import type { Pending } from '../../../application/fleet/read.ts';
import { request } from './deadline.ts';
import type { Request } from './transport.ts';
import { whileVisible } from './visible.ts';
import { breaking } from './watched.ts';
import type { Acts, Link, Told } from './watched.ts';

export const LINE_EVERY = 10_000;
export const TREE_EVERY = 60_000;

type Schedule = {
    readonly acts?: Acts;
    readonly every?: number | undefined;
    readonly at?: ((answer: unknown) => number) | undefined;
    readonly ready?: () => boolean;
    readonly report?: ((read: Pending) => void) | undefined;
    readonly poll?: boolean;
};

// invariant: the schedule starts after a reply or expiry, never while a request is outstanding.
// invariant: a one-time read retries absence only and rechecks its seat on every attempt.
// invariant: each good answer doubles the wait before the next up to a minute, and a break or an expiry starts over.
export function watched(
    link: Link,
    asked: Request,
    heard: (told: Told) => void,
    options: Schedule = {},
): () => void {
    const { every, acts, poll = false } = options;
    let finished = false;
    const breaks = breaking(poll ? 0 : 1);
    return whileVisible(link.visibility, () => {
        let wait: (() => void) | undefined;
        let hang: (() => void) | undefined;
        let pace = every;
        function open(): void {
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
            if (broken) {
                ms = breaks.after(told.kind === 'absent');
                pace = every;
            } else {
                breaks.clear();
                pace &&= Math.min(TREE_EVERY, pace * 2);
            }
            if (ms === undefined) {
                finished = true;
            } else {
                wait = link.timer.after(ms, open);
            }
            heard(told);
        }
        open();
        const off = acts?.heard(() => {
            if (wait) {
                wait();
                open();
            }
        });
        return () => {
            off?.();
            wait?.();
            hang?.();
        };
    });
}
