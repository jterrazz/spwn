import type { Context } from './context.ts';

// value: whether the time passed, false when the context ended first.
export async function paused(context: Context, ms: number): Promise<boolean> {
    if (context.signal.aborted) {
        return false;
    }
    return await new Promise((resolve) => {
        const ended = (): void => {
            clearTimeout(timer);
            resolve(false);
        };
        const timer = setTimeout(() => {
            context.signal.removeEventListener('abort', ended);
            resolve(true);
        }, ms);
        context.signal.addEventListener('abort', ended, { once: true });
    });
}
