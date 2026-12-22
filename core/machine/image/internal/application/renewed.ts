import { besideOf } from '../../../../kernel/call/beside.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Held } from '../domain/image.ts';
import type { Store } from './gateway/store.ts';

// value: an image asked for: its name, the gigabytes its disk may take when its publisher says it, whether what is held
// is what was asked, whether it is made again even so, what makes it, under its own name or beside it, and the name typed
// to let a doubtful guest go.
export type Wanted = {
    readonly again?: boolean;
    readonly disk?: number | undefined;
    readonly make: (beside: boolean) => Promise<void>;
    readonly name: string;
    readonly same: (held: Held) => boolean;
    readonly unproved?: string | undefined;
};

// invariant: an image held is replaced only by a whole new copy, made beside it and swapped once it is ready. A swap an
// earlier engine left halfway is finished first, and when that gives what is asked, nothing is made. It answers
// whether anything changed.
async function made(context: Context, store: Store, wanted: Wanted): Promise<boolean> {
    const { again = false, disk, make, name, same } = wanted;
    if (wanted.unproved === name) {
        await store.adopt(context, name);
    }
    const finished = await store.settle(context, name);
    const [held, there] = await store.held(context, name);
    if (there && same(held) && (finished || !again)) {
        return finished;
    }
    if (!(await store.replaces(context, name, disk))) {
        await make(false);
        return true;
    }
    await besideOf(context)(async () => {
        await make(true);
    });
    await store.swap(context, name);
    return true;
}

// value: whether anything changed, its copy said as one underway meanwhile.
export async function renewed(context: Context, store: Store, wanted: Wanted): Promise<boolean> {
    return await store.copying(wanted.name, async () => await made(context, store, wanted));
}
