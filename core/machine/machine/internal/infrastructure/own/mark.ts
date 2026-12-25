import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../contract/modes.ts';
import { holding } from '../../domain/name.ts';
import type { Making } from './create.ts';
import { holderOf } from './holder.ts';
import { unread, written } from './record.ts';
import { utc } from './said.ts';

// invariant: the name of a build guest is refused when a guest, a record or a record's folded name holds it, and
// nothing is changed. A record an interrupted build left holds nothing once the hypervisor lists no guest under its
// name, or once that guest is to go first (`clears`). It answers whether such a record is left to clear.
export async function markable(
    context: Context,
    { book }: Pick<Making, 'book'>,
    opened: Hypervisor,
    { clears, name }: { readonly clears: boolean; readonly name: string },
): Promise<boolean> {
    const all = await opened.guests(context);
    const guests = all.map((guest) => guest.name).filter((guest) => !clears || guest !== name);
    const left = !guests.includes(name) && (await holderOf(context, book, name)) === 'build';
    const [records] = await book.list(context);
    const others = records.filter((row) => !left || row.key !== name).map((row) => row.document);
    const [, found] = left ? [undefined, false] : await book.get(context, name);
    if (found || holding(others, guests)(name)) {
        throw taken.of(name);
    }
    return left;
}

// invariant: a guest another brick of the engine makes, an image's build guest, is written down as Spwn's before it is
// made, under an id nothing holds, named by it, with the image it is made from and its system unread; its record is
// taken back by the brick that made it, once its guest is gone.
export async function marked(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly image: string; readonly name: string },
): Promise<void> {
    const { image, name } = asked;
    if (await markable(context, host, opened, { clears: false, name })) {
        await host.book.delete(context, name);
    }
    await host.book.amend(context, name, (_kept, found) => {
        if (found) {
            throw taken.of(name);
        }
        const made = utc(host.clock);
        return written({ cloning: true, id: name, image, made, name, system: unread });
    });
}
