import type { Pending } from '../../../application/fleet/read.ts';
import refusals from './fleet/refusals.generated.json' with { type: 'json' };
import { heardOnce } from './watched.ts';
import type { Timer, Told, Transport } from './watched.ts';

type Stop = () => void;
type Listen<T> = (answer: (value: T) => void, expire: (said: string) => void) => Stop;
type Options = {
    readonly report: ((read: Pending) => void) | undefined;
    readonly resumeAfter?: number;
};

// invariant: either end can observe the deadline first. An engine timeout retires the same
// invariant: read as silence at this end, without starting a second wait.
export function oneRead(
    transport: Transport,
    asked: Parameters<typeof heardOnce>[1],
): Listen<Told> {
    return (answer, expire) =>
        heardOnce(transport, asked, (told) => {
            if (told.kind === 'failure' && told.failure.code === refusals.readTimeout) {
                expire('The engine did not finish the read in time.');
            } else {
                answer(told);
            }
        });
}

function armed(timer: Timer, slow: () => void, expired: (said: string) => void): Stop {
    const delay = timer.after(4000, slow);
    const deadline = timer.after(30_000, () => {
        expired('No response.');
    });
    return () => {
        delay();
        deadline();
    };
}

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
        const expire = (said: string): void => {
            if (state !== 'waiting') {
                return;
            }
            state = 'expired';
            clear();
            cancel?.();
            cancel = undefined;
            if (resumeAfter !== undefined) {
                resume = timer.after(resumeAfter, retry);
            }
            report?.({ kind: 'unread', said, retry });
        };
        const slow = (): void => {
            if (state === 'waiting') {
                report?.({ kind: 'waiting', retry });
            }
        };
        const clear = armed(timer, slow, expire);
        stop = () => {
            state = 'stopped';
            clear();
            resume?.();
            cancel?.();
        };
        report?.({ kind: 'waiting' });
        const receive = (value: T): void => {
            if (state === 'waiting' || state === 'open') {
                state = 'open';
                clear();
                answer(value);
            }
        };
        cancel = listen(receive, expire);
    }
    start();
    return () => {
        stop();
    };
}
