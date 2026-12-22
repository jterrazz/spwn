import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { building } from './record.ts';
import type { Record } from './record.ts';

// value: whose a guest is by the records of the machines: one an image is built in, any other machine, or none of
// Spwn's. A record that cannot be read is a machine's, so nothing is removed on its account.
export async function holderOf(
    context: Context,
    book: Book<Record>,
    id: string,
): Promise<'build' | 'machine' | undefined> {
    try {
        const [kept, found] = await book.get(context, id);
        return found ? (kept && building(kept) ? 'build' : 'machine') : undefined;
    } catch {
        return 'machine';
    }
}
