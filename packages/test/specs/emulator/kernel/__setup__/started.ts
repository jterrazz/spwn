import type { EmulatedKernel } from '@spwn/test/double';

type Spawn = Parameters<EmulatedKernel['spawn']>[0];
export type Child = Extract<
    Awaited<ReturnType<EmulatedKernel['spawn']>>,
    { value: unknown }
>['value'];

// value: the programs the process tests start, each piped and as a kernel case hands it: `/bin/cat` and `/bin/sleep`
// of thirty seconds; and the one input a case writes `cat`.
export const cat: Omit<Spawn, 'session'> = {
    args: [],
    environment: {},
    program: '/bin/cat',
    streams: 'piped',
};

export const catInput = 'a line\nanother\n';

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
