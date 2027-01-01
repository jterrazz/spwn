import type { Handler } from '@spwn/core/kernel/call/call';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { Door, most } from '../../door.ts';
import type { Sessions } from '../../session.ts';
import { joined } from './specimens.ts';

export const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };
export const lab = { creation: 'lab@20261130T000000Z', id: 'lab' };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const drained = async (): Promise<void> => {
    await Promise.resolve();
};

// value: every byte the engine wrote to a machine until it closed the connection.
async function heard(machine: Dialled): Promise<string> {
    let said = '';
    for (let chunk = await machine.read(); chunk !== undefined; chunk = await machine.read()) {
        said += decoder.decode(chunk);
    }
    return said;
}

// value: a wait the end of its signal cuts short.
export async function wait(ms: number, cancelled?: AbortSignal): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ended = (): void => {
        resolve(undefined);
    };
    const timer = setTimeout(ended, ms);
    cancelled?.addEventListener('abort', ended);
    if (cancelled?.aborted !== true) {
        await promise;
    }
    clearTimeout(timer);
}

// value: a door over those calls, its limits those of the engine but the ones a proof says, and a machine that writes
// words on a connection of it; the log it fills, and a clock the proof moves.
export function door(
    calls: readonly Handler[],
    limits: Partial<typeof most> = {},
    sessions?: Sessions,
) {
    const lines: string[] = [];
    const clock = { now: 0 };
    const logged = {
        log: {
            spoken: new Map(),
            write: (line: string) => {
                lines.push(line);
            },
        },
        now: () => clock.now,
        wait,
    };
    const { answer } = new Door(calls, { ...logged, sessions }, { ...most, ...limits });
    const opens = (caller = dev, context: Context = background()) => {
        const [here, there] = joined();
        answer(context, { ...here, drained }, caller, 'engine');
        return { ...there, said: heard(there) };
    };
    const writes = (words: string, caller = dev, context: Context = background()) => {
        const connection = opens(caller, context);
        connection.write(encoder.encode(words));
        return connection;
    };
    return {
        answer,
        asks: async (call: string, caller = dev) =>
            await writes(`{"call":"${call}","input":{}}\n`, caller).said,
        clock,
        lines,
        opens,
        takes: (connection: Parameters<typeof answer>[1]) => {
            answer(background(), connection, dev, 'engine');
        },
        writes,
    };
}
