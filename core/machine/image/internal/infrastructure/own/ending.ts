import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../../kernel/confirmation/doing.ts';

// value: the acts on images whose end an engine that opens settles, as they would have said it.
const ends = ['images.build', 'images.update'];

// invariant: only a change is said: an act said by a look would have every check that any act may change read again.
export async function ending<T>(context: Context, work: () => Promise<T>): Promise<T> {
    return await doing(context, ends, work);
}
