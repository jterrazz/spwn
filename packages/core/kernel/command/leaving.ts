import { asksFor, isPlanning } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { halts } from '../call/halts.ts';
import { worded } from '../call/meta.ts';
import { isGiven, namedOf, typedOf } from '../confirmation/confirmation.ts';
import { withCancel } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { Lines } from './lines.ts';

// value: the one line a face says after its call: the person who asked no longer wants it.
export const cancelLine = '{"cancel":true}';

// value: what a face is told of an act its person left before it ended: it was asked, and the engine runs it to its end.
export class GoesOnError extends Error {
    readonly meta: Meta;
    override readonly name = 'GoesOnError';

    constructor(meta: Meta) {
        super(`${meta.name} goes on`);
        this.meta = meta;
    }
}

// value: whether what was asked goes on once its asker went: an act, neither its plan, nor one that halts, nor one
// that waits for a word it was not given.
export function goesOn(meta: Meta, context: Context, input: string): boolean {
    const acts = meta.acts || meta.confirms || meta.plans;
    if (!acts || halts(meta, input) || isPlanning(context)) {
        return false;
    }
    const asks = meta.confirms && (meta.when === '' || worded(meta, input)) && asksFor(meta, input);
    return !asks || isGiven(context) || `${typedOf(context)}${namedOf(context)}` !== '';
}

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
    asked: { readonly attended: boolean; readonly input: string; readonly meta: Meta },
): readonly [Context, () => Promise<void>] {
    const { attended, input, meta } = asked;
    if (meta.watch || meta.follows) {
        return until(context, async () => {
            await reading.drain();
        });
    }
    if (attended && halts(meta, input)) {
        return until(context, async () => await reading.next());
    }
    return [context, unwatched];
}
