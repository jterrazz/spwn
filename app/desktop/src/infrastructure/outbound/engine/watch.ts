import { FIRST_BREAK, NEXT_BREAK, parsed } from './watched.ts';
import type { Acts, Heard, Link, Told } from './watched.ts';

// value: how long a watch waits before it asks again what it answered.
export const EVERY = 2000;

// value: how long the window waits before it asks the engine's line again, its status and its verdict, once they were
// value: answered: a change of the engine is seen within it, and a break is asked again within a second or two.
export const LINE_EVERY = 10_000;

// value: how long the window waits before it asks the tree again, once it was answered: the tree reads This Mac, `gh
// value: api` among its reads, so it is asked once a minute, and again at once after an act the window ran (E2E-FIX-A
// value: #25).
export const TREE_EVERY = 60_000;

/**
 * What a watch asks: the `call` and its `input`; how long it waits after an answer, `every`, `EVERY` unless handed;
 * and the `acts` whose every answer asks it again at once, while it waits.
 */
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

/**
 * A call asked again and again while it is watched: each answer, or failure, is told, then the call is asked again
 * after `every`, and at once when one of its `acts` is answered while it waits. A call the engine broke on, absent or
 * lost, is told and opened again after `FIRST_BREAK`, and after `NEXT_BREAK` on a break that follows a break with no
 * answer between them; once the engine answered, the next break waits `FIRST_BREAK` again. What it returns stops the
 * watch and hangs up the call in flight.
 */
export function watched(link: Link, asked: Asked, told: (told: Told) => void): () => void {
    let stopped = false;
    let broken = 0;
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
            const after = broken === 0 ? (asked.every ?? EVERY) : FIRST_BREAK;
            wait = link.timer.after(broken > 1 ? NEXT_BREAK : after, open);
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
