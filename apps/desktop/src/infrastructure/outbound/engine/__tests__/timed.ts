import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import type { Heard, Timer, Word } from '../watched.ts';

// value: one call asked of the engine, with its word, held until a proof tells it what to say.
export type Held = {
    call: string;
    input: unknown;
    tell: (heard: Heard) => void;
    hung: boolean;
    word: undefined | Word;
};

// value: a clock moved by hand, and an engine whose every call is held until a proof tells it what to say.
export function bench(): {
    readonly asked: Held[];
    readonly move: (ms: number) => void;
    readonly timer: Timer;
    readonly transport: Lined;
} {
    let now = 0;
    const waits: { at: number; run: () => void; stopped: boolean }[] = [];
    const asked: Held[] = [];
    return {
        asked,
        move: (ms) => {
            now += ms;
            for (const wait of waits.filter((each) => !each.stopped && each.at <= now)) {
                wait.stopped = true;
                wait.run();
            }
        },
        timer: {
            after: (ms, run) => {
                const wait = { at: now + ms, run, stopped: false };
                waits.push(wait);
                return () => {
                    wait.stopped = true;
                };
            },
            now: () => new Date(Date.UTC(2026, 11, 4, 9, 0, 0) + now),
        },
        transport: lined((call, input, tell, word) => {
            const held = { call, hung: false, input, tell, word };
            asked.push(held);
            return () => {
                held.hung = true;
            };
        }),
    };
}
