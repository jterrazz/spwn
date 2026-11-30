import { Channel, invoke } from '@tauri-apps/api/core';

import type { Heard, Timer, Transport, Word } from './watched.ts';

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
            call,
            channel,
            confirmed: word.confirmed === true,
            input,
            target: word.target ?? null,
            typed: word.typed ?? null,
        });
    } catch (error: unknown) {
        return String(error);
    }
}

/**
 * A call asked through the process of the desktop, which holds the one connection a call is: every line it tells
 * comes on the channel of that call, and hanging up closes the connection. A call the process refuses is the engine
 * lost, in the process's words.
 */
export const tauriTransport: Transport = (call, input, heard, word = {}) => {
    let hung = false;
    let handle: number | undefined;
    const channel = new Channel<Heard>((told) => {
        if (!hung) {
            heard(told);
        }
    });
    void (async () => {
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
    })();
    return () => {
        hung = true;
        if (handle !== undefined) {
            void invoke('next_hang', { handle });
        }
    };
};

/** The clock of the window. */
export const windowTimer: Timer = {
    after: (ms, then) => {
        const waiting = setTimeout(then, ms);
        return () => {
            clearTimeout(waiting);
        };
    },
};
