import { parsed, retryAfter } from './watched.ts';
import type { Acts, Heard, Link, Told } from './watched.ts';

// value: how long a watch waits before it asks again what it answered.
export const EVERY = 2000;

// value: the first wait for status and verdict. Successful reads double the delay up to one minute.
export const LINE_EVERY = 10_000;

// value: how long the window waits before it asks the tree again, once it was answered: the tree reads This Mac, `gh
// value: api` among its reads, so it is asked once a minute, and again at once after an act the window ran (E2E-FIX-A
// value: #25).
export const TREE_EVERY = 60_000;

// value: the call and input a watch asks, the interval between reads and the acts that trigger an immediate read.
export type Asked = {
    readonly acts?: Acts;
    readonly call: string;
    readonly every?: number;
    readonly input: Readonly<Record<string, unknown>>;
};

// value: what is hung up and stopped before the first call is asked: nothing.
const nothing = (): undefined => undefined;

// value: what one line heard of a watched call is: a break, the engine absent, lost or done before it answered; an
// value: answer or a failure; or nothing yet, a line this watch does not read.
function readOf(heard: Heard): undefined | { readonly broke: boolean; readonly told: Told } {
    if (heard.kind === 'absent' || heard.kind === 'lost') {
        return { broke: true, told: heard };
    }
    if (heard.kind === 'ended') {
        return {
            broke: true,
            told: { kind: 'lost', said: 'the engine ended the call before it answered' },
        };
    }
    const line = parsed(heard.line);
    return line === undefined ? undefined : { broke: line.kind === 'lost', told: line };
}

// invariant: an answer resets the retry delay. Broken connections back off separately.
// invariant: stopping cancels both the timer and the active call.
export function watched(link: Link, asked: Asked, told: (told: Told) => void): () => void {
    let stopped = false;
    let broken = 0;
    let delay = asked.every ?? EVERY;
    let flying = false;
    let hang: () => void = nothing;
    let wait: () => void = nothing;
    function open(): void {
        flying = true;
        hang = link.transport(asked.call, asked.input, (heard) => {
            const read = stopped || !flying ? undefined : readOf(heard);
            if (read === undefined) {
                return;
            }
            flying = false;
            broken = read.broke ? broken + 1 : 0;
            told(read.told);
            hang();
            if (stopped) {
                return;
            }
            wait = link.timer.after(
                broken === 0 ? delay : retryAfter(broken, heard.kind === 'absent'),
                open,
            );
            delay = broken === 0 ? Math.min(TREE_EVERY, delay * 2) : (asked.every ?? EVERY);
        });
    }
    open();
    const unheard =
        asked.acts?.heard(() => {
            if (!stopped && !flying) {
                wait();
                open();
            }
        }) ?? nothing;
    return () => {
        stopped = true;
        unheard();
        wait();
        hang();
    };
}
