import { besideOf } from '../../../../kernel/call/beside.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Held } from '../domain/image.ts';
import type { Store } from './gateway/store.ts';

// value: an image asked for: its name, the gigabytes its disk may take when its publisher says it, whether what is held
// is what was asked, whether it is made again even so, and what makes it, under its own name or beside it.
export type Wanted = {
    readonly again?: boolean;
    readonly disk?: number | undefined;
    readonly make: (beside: boolean) => Promise<void>;
    readonly name: string;
    readonly same: (held: Held) => boolean;
};

// invariant: an image held is replaced only by a whole new copy, made beside it and swapped once it is ready. A swap an
// earlier engine left halfway is finished first, and when that gives what is asked, nothing is made. It answers
// whether anything changed.
export async function renewed(context: Context, store: Store, wanted: Wanted): Promise<boolean> {
    const { again = false, disk, make, name, same } = wanted;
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
