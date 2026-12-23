import { Channel, invoke } from '@tauri-apps/api/core';

import type { Work } from '../../../application/gateway/work.ts';
import { sealed } from './deadline.ts';
import type { Line } from './deadline.ts';
import type { Heard, Timer, Word } from './watched.ts';

// value: a word as the process takes it: every part it may hold, null when the owner gave none.
export const wordSent = (word: Word) => ({
    confirmed: word.confirmed === true,
    planned: word.planned === true,
    seen: word.seen ?? null,
    shown: word.shown ?? null,
    target: word.target ?? null,
    typed: word.typed ?? null,
});

// value: a call asked of the process, with its word: the handle it answers once it holds the connection, or why it
// value: refused.
async function asked(
    call: string,
    input: Readonly<Record<string, unknown>>,
    channel: Channel<Heard>,
    word: Word,
): Promise<number | string> {
    try {
        return await invoke<number>('next_ask', {
            ...wordSent(word),
            call,
            channel,
            input,
        });
    } catch (error: unknown) {
        return String(error);
    }
}

/**
 * A call asked through the process of the desktop, which holds the one connection a call is: every line it tells
 * comes on the channel of that call, and hanging up closes the connection. A call the process refuses is the engine
 * lost, in the process's words. Each ask and each hang-up is begun in the `work` the desktop holds.
 */
export function tauriTransport(work: Work): Line {
    return sealed((call, input, heard, word = {}) => {
        let hung = false;
        let handle: number | undefined;
        const channel = new Channel<Heard>((told) => {
            if (!hung) {
                heard(told);
            }
        });
        work.begin(async () => {
            const given = await asked(call, input, channel, word);
            if (typeof given === 'string') {
                if (!hung) {
                    heard({ kind: 'lost', said: given });
                }
                return;
            }
            handle = given;
            if (hung) {
                await invoke('next_hang', { handle: given });
            }
        });
        return () => {
            hung = true;
            const held = handle;
            if (held !== undefined) {
                work.begin(async () => await invoke('next_hang', { handle: held }));
            }
        };
    });
}

/** The clock of the window. */
export const windowTimer: Timer = {
    after: (ms, then) => {
        const waiting = setTimeout(then, ms);
        return () => {
            clearTimeout(waiting);
        };
    },
    now: () => new Date(),
};

// invariant: each desktop counts only its own pending timers and completed ticks.
export function countedTimer(clock: Timer): Timer & { readonly counts: () => readonly number[] } {
    let ticks = 0;
    const pending = new Set<() => void>();
    return {
        ...clock,
        counts: () => [pending.size, ticks],
        after: (ms, then) => {
            const cancel = clock.after(ms, () => {
                pending.delete(cancel);
                ticks += 1;
                then();
            });
            pending.add(cancel);
            return () => {
                pending.delete(cancel);
                cancel();
            };
        },
    };
}
