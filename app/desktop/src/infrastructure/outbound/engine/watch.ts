import type { Pending } from '../../../application/fleet/read.ts';
import { request } from './deadline.ts';
import type { Request } from './transport.ts';
import { whileVisible } from './visible.ts';
import { FIRST_BREAK, NEXT_BREAK, retryAfter } from './watched.ts';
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
export function watched(
    link: Link,
    asked: Request,
    heard: (told: Told) => void,
    options: Schedule = {},
): () => void {
    const { every, acts, poll = false } = options;
    let finished = false;
    let breaks = 0;
    return whileVisible(link.visibility, () => {
        let wait: (() => void) | undefined;
        let hang: (() => void) | undefined;
        function open(): void {
            wait = undefined;
            if (finished) {
                return;
            }
            hang = request(link, asked, answer, {
                ...options,
                ...(every === undefined ? {} : { resumeAfter: every }),
            });
        }
        function answer(told: Told) {
            const broken = told.kind === 'absent' || (poll && told.kind === 'lost');
            breaks = broken ? breaks + 1 : 0;
            const delay = poll ? (breaks > 1 ? NEXT_BREAK : FIRST_BREAK) : retryAfter(breaks + 1);
            const ms = broken ? delay : every;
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
