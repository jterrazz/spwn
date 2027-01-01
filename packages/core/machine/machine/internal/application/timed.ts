import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../../../kernel/confirmation/racing.ts';
import type { Doorway } from './doors.ts';

// value: a context that also ends once that long has passed, in milliseconds.
export function within(context: Context, most: number): Context {
    return {
        signal: AbortSignal.any([context.signal, AbortSignal.timeout(most)]),
        values: context.values,
    };
}

// value: a guest's sshd each of whose steps is cut once it took that long.
export function limited(shell: Doorway, most: number): Doorway {
    return {
        allows: async (context) => await shell.allows(within(context, most)),
        close: shell.close.bind(shell),
        gone: shell.gone,
        inward: async (context, ...asked) => {
            await shell.inward(within(context, most), ...asked);
        },
        run: async (context, ...asked) => await shell.run(within(context, most), ...asked),
    };
}

// value: a wait the end of its signal cuts short, which holds no process open.
export async function waited(signal: AbortSignal, milliseconds: number): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const timer = setTimeout(resolve, milliseconds);
    timer.unref();
    await unlessEnded(signal, promise);
    clearTimeout(timer);
}
