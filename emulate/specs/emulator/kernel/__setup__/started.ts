import type { EmulatedKernel } from '@spwn/emulate';

type Spawn = Parameters<EmulatedKernel['spawn']>[0];
export type Child = Extract<
    Awaited<ReturnType<EmulatedKernel['spawn']>>,
    { value: unknown }
>['value'];

// value: the programs the process tests start: `/bin/cat`, the pair of sleeps whose script says it forked, and
// `/bin/sleep` of thirty seconds; each piped.
export const cat: Omit<Spawn, 'session'> = {
    args: [],
    environment: {},
    program: '/bin/cat',
    streams: 'piped',
};

export const pair: Omit<Spawn, 'session'> = {
    args: ['-c', 'sleep 30 & echo forked; exec sleep 30'],
    environment: { PATH: '/usr/bin:/bin' },
    program: '/bin/sh',
    streams: 'piped',
};

export const sleeper: Omit<Spawn, 'session'> = {
    args: ['30'],
    environment: {},
    program: '/bin/sleep',
    streams: 'piped',
};

// value: a program started, or the test's failure when the kernel refused it.
export async function started(kernel: EmulatedKernel, spawn: Spawn): Promise<Child> {
    const told = await kernel.spawn(spawn);
    if ('errno' in told) {
        throw new Error(`the start was refused: ${kernel.named(told.errno)}`);
    }
    return told.value;
}

// value: what a stream of a program says until its end.
export async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    let text = '';
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        text += new TextDecoder().decode(chunk);
    }
    return text;
}
