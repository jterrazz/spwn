import type { Pending } from '../../../application/fleet/read.ts';
import type { Timer } from './watched.ts';

type Stop = () => void;
type Listen<T> = (answer: (value: T) => void) => Stop;
type Options = {
    readonly report: ((read: Pending) => void) | undefined;
    readonly resumeAfter?: number;
};

// invariant: one wait per request, below any sharing or projections. Its retry expires with
// invariant: the request. A watch that has delivered a document may stay quiet indefinitely.
export function bounded<T>(
    timer: Timer,
    listen: Listen<T>,
    answer: (value: T) => void,
    { report, resumeAfter }: Options,
): Stop {
    let stop: Stop;
    function start(): void {
        let state: 'expired' | 'open' | 'stopped' | 'waiting' = 'waiting';
        let cancel: Stop | undefined;
        let resume: Stop | undefined;
        const retry = (): void => {
            if (state === 'waiting' || state === 'expired') {
                stop();
                start();
            }
        };
        const slow = timer.after(4000, () => {
            if (state === 'waiting') {
                report?.({ kind: 'waiting', retry });
            }
        });
        const deadline = timer.after(30_000, () => {
            if (state !== 'waiting') {
                return;
            }
            state = 'expired';
            cancel?.();
            cancel = undefined;
            if (resumeAfter !== undefined) {
                resume = timer.after(resumeAfter, retry);
            }
            report?.({ kind: 'unread', said: 'No response.', retry });
        });
        const clear = (): void => {
            slow();
            deadline();
        };
        stop = () => {
            state = 'stopped';
            clear();
            resume?.();
            cancel?.();
        };
        report?.({ kind: 'waiting' });
        cancel = listen((value) => {
            if (state === 'waiting' || state === 'open') {
                state = 'open';
                clear();
                answer(value);
            }
        });
    }
    start();
    return () => {
        stop();
    };
}
