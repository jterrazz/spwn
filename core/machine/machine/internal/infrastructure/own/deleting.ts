import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { running as active } from '../../../../hypervisor/contract/modes.ts';
import { noMachine, running } from '../../../contract/modes.ts';
import { deletable, find } from '../../domain/machine.ts';
import type { Machine } from '../../domain/machine.ts';
import { unheld } from '../../domain/name.ts';
import type { Benches } from './benches.ts';
import { unclaimed } from './create.ts';
import { forgettable } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { written } from './record.ts';
import type { Record } from './record.ts';
import { is } from './said.ts';

type Deleting = {
    readonly benches: Pick<Benches, 'beforeDelete'>;
    readonly book: Book<Record>;
    readonly forget: Forgetting | undefined;
    readonly machines: (context: Context) => Promise<readonly Machine[]>;
    readonly open: (context: Context) => Promise<Hypervisor>;
};

// invariant: only a stopped guest can be deleted. Its record stays until the guest is gone.
export async function deleted(context: Context, host: Deleting, name: string): Promise<void> {
    const machine = find(await host.machines(context), name);
    deletable(machine);
    const forget = await forgettable(context, host.book, machine, host.forget);
    if (machine.state === 'not-made') {
        await unclaimed(context, host.book, machine.id);
    } else {
        const opened = await host.open(context);
        await host.benches.beforeDelete(context, name);
        await opened.delete(context, name).catch((error: unknown) => {
            throw is(error, active) ? running.of(name) : error;
        });
        await host.book.delete(context, name);
    }
    await forget();
}

// invariant: renaming only changes the display name, and answers the one it had. All ids remain reserved.
export async function renamed(
    context: Context,
    book: Book<Record>,
    id: string,
    name: string,
): Promise<string> {
    const [records] = await book.list(context);
    unheld(
        records.map((row) => row.document),
        name,
        id,
    );
    let before = '';
    await book.amend(context, id, (kept, found) => {
        if (!found || kept === undefined) {
            throw noMachine.of(id);
        }
        before = kept.name;
        return written({ ...kept, name });
    });
    return before;
}
