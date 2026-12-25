import { besideOf } from '../../../../kernel/call/beside.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { answered } from '../../../../kernel/confirmation/known.ts';
import { cancelled } from '../../contract/cancelled.ts';
import { nextGuestOf } from '../domain/image.ts';
import type { Held } from '../domain/image.ts';
import type { Store } from './gateway/store.ts';
import { going, halted, haltedAt, lasting } from './halted.ts';

// value: an image asked for: its name, the gigabytes its disk may take when its publisher says it, whether what is held
// is what was asked, whether it is made again even so, and what makes it, under its own name or beside it.
export type Wanted = {
    readonly again?: boolean;
    readonly disk?: number | undefined;
    readonly make: (beside: boolean) => Promise<void>;
    readonly name: string;
    readonly same: (held: Held) => boolean;
};

// value: whether what runs can no longer be undone, so a cancel waits for its end and its failure is a real one.
type Placing = { now: boolean };

async function placed<T>(placing: Placing, act: () => Promise<T>): Promise<T> {
    placing.now = true;
    const done = await act();
    placing.now = false;
    return done;
}

// invariant: an image held is replaced only by a whole new copy, made beside it and swapped once it is ready. A swap an
// earlier engine left halfway is finished first, and when that gives what is asked, nothing is made. A call cancelled
// before the swap takes its whole copy away; one cancelled in the swap ends it. It answers whether anything changed.
async function made(
    context: Context,
    store: Store,
    wanted: Wanted,
    placing: Placing,
): Promise<boolean> {
    const { again = false, disk, make, name, same } = wanted;
    const whole = lasting(context);
    if (answered(context, name) !== '') {
        await store.adopt(context, name);
    }
    const finished = await placed(placing, async () => await store.settle(whole, name));
    const [held, there] = await store.held(whole, name);
    if (there && same(held) && (finished || !again)) {
        return finished;
    }
    going(context, name);
    if (!(await store.replaces(context, name, disk))) {
        await make(false);
        return true;
    }
    await besideOf(context)(async () => {
        await make(true);
    });
    if (halted(context)) {
        await store.delete(whole, nextGuestOf(name));
        throw cancelled.of(name);
    }
    await placed(placing, async () => {
        await store.swap(whole, name);
    });
    return true;
}

// value: whether anything changed, its copy said as one underway meanwhile.
// invariant: what a cancelled call threw as it was undone is said as the cancel, with what is left of it, never as a
// step that failed.
export async function renewed(context: Context, store: Store, wanted: Wanted): Promise<boolean> {
    const { name } = wanted;
    const placing = { now: false };
    going(context, name);
    try {
        return await store.copying(name, async () => await made(context, store, wanted, placing));
    } catch (error) {
        throw halted(context) && !placing.now ? await haltedAt(context, store, name) : error;
    }
}
