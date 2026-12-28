import type { Hearing, Pending } from '../../../application/fleet/read.ts';
import refusals from './fleet/refusals.generated.json' with { type: 'json' };
import type { Link, Told } from './watched.ts';

// value: what is said while Ubuntu's list of software comes to a new computer, how long that is waited for in all, and
// value: the least time between two tries, each of which the engine holds for about fifteen seconds.
const COMING = "Downloading Ubuntu's list of software";
const LONGEST = 30 * 60_000;
const APART = 1000;

type Stop = () => void;
type Notice = {
    readonly act: boolean;
    readonly hold: () => void;
    readonly show: (read?: Pending) => void;
};

// value: the wait told to the reader that draws it itself, else in the notice every read shares.
export function sayComing(own: Hearing['coming'], show: Notice['show']): void {
    if (own) {
        own(COMING);
    } else {
        show({ kind: 'waiting', acting: `${COMING}.` });
    }
}

// invariant: a plan that waits for the list of software is asked again by itself, one try at a time, until it passes,
// invariant: fails for another reason, takes too long, or its reader leaves.
export function triesOf(
    link: Link,
    notice: Notice,
    { begun, ready }: { readonly begun?: () => void; readonly ready?: () => boolean },
) {
    const now = (): number => link.timer.now?.().getTime() ?? Date.now();
    let first: number | undefined;
    let last = 0;
    let wake: Stop | undefined;
    // value: whether a try may be made now.
    function begin(): boolean {
        begun?.();
        last = now();
        first ??= last;
        if (ready?.() === false) {
            notice.show();
            return false;
        }
        return true;
    }
    function heard(told: Told, start: Stop, answer: (told: Told) => void): void {
        const comes = told.kind === 'failure' && told.failure.code === refusals.listDownloading;
        if (!comes || notice.act || now() - (first ?? last) >= LONGEST) {
            answer(told);
            return;
        }
        notice.hold();
        const rest = last + APART - now();
        if (rest > 0) {
            wake = link.timer.after(rest, start);
        } else {
            start();
        }
    }
    const leaving =
        (stop: Stop): Stop =>
        () => {
            wake?.();
            notice.show();
            stop();
        };
    return { begin, heard, leaving };
}
