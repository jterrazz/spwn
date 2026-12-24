import type { Meta } from '../call/call.ts';
import { withCancel } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { Lines } from './lines.ts';

// value: the one line a face says after its call: the person who asked no longer wants it.
export const cancelLine = '{"cancel":true}';

async function aborted(context: Context): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    if (context.signal.aborted) {
        resolve(undefined);
    } else {
        context.signal.addEventListener(
            'abort',
            () => {
                resolve(undefined);
            },
            { once: true },
        );
    }
    await promise;
}

// value: the call ended by its reader going, or by its context ending first; a read that fails is a reader gone.
async function ended(
    left: () => Promise<unknown>,
    watching: Context,
    gone: () => void,
): Promise<void> {
    try {
        await Promise.race([left(), aborted(watching)]);
    } catch {
        return;
    } finally {
        gone();
    }
}

function until(
    context: Context,
    left: () => Promise<unknown>,
): readonly [Context, () => Promise<void>] {
    const [watching, gone] = withCancel(context);
    const ending = ended(left, watching, gone);
    return [
        watching,
        async () => {
            gone();
            await ending;
        },
    ];
}

async function unwatched(): Promise<void> {
    await Promise.resolve();
}

// value: the context a call answers in, and its end, which waits for the watch of its reader to settle.
// invariant: a watch or a follow ends when its reader goes. A call that halts ends when the person who asked it goes,
// or says so on a line of its own, and only when a person was said to attend it: the command line says so and the
// window never does, so a window that closes cancels nothing. Any other call keeps the context it is handed, which may
// outlive its answer.
export function leaving(
    context: Context,
    reading: Lines,
    asked: { readonly attended: boolean; readonly meta: Meta },
): readonly [Context, () => Promise<void>] {
    const { attended, meta } = asked;
    if (meta.watch || meta.follows) {
        return until(context, async () => {
            await reading.drain();
        });
    }
    if (meta.halts === true && attended) {
        return until(context, async () => await reading.next());
    }
    return [context, unwatched];
}
