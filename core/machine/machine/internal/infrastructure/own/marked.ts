import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../contract/modes.ts';
import { holding } from '../../domain/name.ts';
import type { Making } from './create.ts';
import { unread, written } from './record.ts';
import { utc } from './said.ts';

// invariant: a guest another brick of the engine makes, an image's build guest, is written down as Spwn's before it is
// made, under an id no guest, no record and no record's folded name holds, named by it, with the image it is made from
// and its system unread; its record is taken back by the brick that made it, once its guest is gone.
export async function marked(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly image: string; readonly name: string },
): Promise<void> {
    const { image, name } = asked;
    const guests = await opened.guests(context);
    const [records] = await host.book.list(context);
    const held = holding(
        records.map((row) => row.document),
        guests.map((guest) => guest.name),
    );
    if (held(name)) {
        throw taken.of(name);
    }
    await host.book.amend(context, name, (_kept, found) => {
        if (found) {
            throw taken.of(name);
        }
        return written({ id: name, image, made: utc(host.clock), name, system: unread });
    });
}
