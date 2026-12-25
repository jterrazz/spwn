import { stopOf, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { cancelled, cancelledLeft } from '../../contract/cancelled.ts';
import { buildGuestOf, nextGuestOf } from '../domain/image.ts';
import type { Store } from './gateway/store.ts';

// value: whether a person cancelled this call, which is never what the end of the engine says.
export function halted(context: Context): boolean {
    return stopOf(context)?.aborted === true;
}

// invariant: a call cancelled begins nothing more.
export function going(context: Context, name: string): void {
    if (halted(context)) {
        throw cancelled.of(name);
    }
}

// value: what is read before anything is made, whose end by a cancel is told as one.
export async function reading<T>(context: Context, name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        going(context, name);
        throw error;
    }
}

// value: a context for what cannot be cut half way, and for what undoes a cancelled call: the end of the engine ends
// it, a person's cancel does not.
export function lasting(context: Context): Context {
    const [own, end] = withCancel({ signal: new AbortController().signal, values: context.values });
    const ended = (): void => {
        if (!halted(context)) {
            end();
        }
    };
    context.signal.addEventListener('abort', ended, { once: true });
    if (context.signal.aborted) {
        ended();
    }
    return own;
}

// invariant: a cancelled call says that nothing of it is left only once the guests and the records were read again, and
// names each one that is still there, or that may be when they cannot be read.
export async function haltedAt(
    context: Context,
    store: Store,
    name: string,
): Promise<FailureError> {
    try {
        const left = await store.remains(lasting(context), name);
        return left.length === 0
            ? cancelled.of(name)
            : cancelledLeft.of(`${name}: ${left.join(', ')}`);
    } catch (error) {
        const beside = `${nextGuestOf(name)} or ${buildGuestOf(name)}`;
        return cancelledLeft.because(
            `${name}: whether a new ${name}, ${beside} is still there could not be read`,
            error,
        );
    }
}
