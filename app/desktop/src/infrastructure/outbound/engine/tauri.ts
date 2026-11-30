import { Channel, invoke } from '@tauri-apps/api/core';

import type { Form, Heard, Timer, Transport } from './watched.ts';

// value: a call asked of the process: the handle it answers once it holds the connection, or why it refused. The
// value: word of the sheet goes as the window holds it, and the thing a button was made on with it.
async function asked(
    call: string,
    input: Readonly<Record<string, unknown>>,
    channel: Channel<Heard>,
    form: Form | undefined,
): Promise<number | string> {
    try {
        return await invoke<number>('next_ask', {
            answered: form?.confirmed ?? { kind: 'none' },
            call,
            channel,
            input,
            target: form?.target ?? null,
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
export const tauriTransport: Transport = (call, input, heard, form) => {
    let hung = false;
    let handle: number | undefined;
    const channel = new Channel<Heard>((told) => {
        if (!hung) {
            heard(told);
        }
    });
    void (async () => {
        const given = await asked(call, input, channel, form);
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
