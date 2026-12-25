import type { Context } from '../../../kernel/confirmation/context.ts';
import { asOne, sharedOf } from '../../../kernel/confirmation/sharing.ts';

const lists = {};

// value: the list each hypervisor was asked for by the read underway.
class Lists {
    readonly asked = new Map<object, Promise<string>>();
}

// invariant: a read that says it is one asks its hypervisor for the guests once, however many of its parts need them.
// A plan and an act never do: each of their looks is made afresh, since what they judge may move under them.
export async function underOneList<T>(
    context: Context,
    work: (context: Context) => Promise<T>,
): Promise<T> {
    return await asOne(context, async (within) => {
        sharedOf(within)?.kept.set(lists, new Lists());
        return await work(within);
    });
}

// value: the list a hypervisor gives, by what asks it: the one of the read underway, or a new one outside any.
export async function listOnce(
    context: Context,
    of: object,
    ask: () => Promise<string>,
): Promise<string> {
    const held = sharedOf(context)?.kept.get(lists);
    if (!(held instanceof Lists)) {
        return await ask();
    }
    const asked = held.asked.get(of) ?? ask();
    held.asked.set(of, asked);
    return await asked;
}
