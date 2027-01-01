import type { Left } from '../../../../../kernel/call/stopped.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { answered, changed, doubtOf } from '../../../../../kernel/confirmation/known.ts';
import type { FailureError } from '../../../../../kernel/failure/failure.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { identityOf, provedBy } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { running as active } from '../../../../hypervisor/contract/modes.ts';
import type { Standing } from '../../../contract/documents.ts';
import { strange, unproved } from '../../../contract/guests.ts';
import { noMachine, running } from '../../../contract/modes.ts';
import type { Benches } from '../../application/benches.ts';
import type { Judged } from '../../application/gateway/host.ts';
import { doubtful } from '../../domain/doubt.ts';
import { deletable } from '../../domain/machine.ts';
import type { Machine } from '../../domain/machine.ts';
import { guestNamed, unheld } from '../../domain/name.ts';
import { unclaimed } from './create.ts';
import { forgettable } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { goneOf } from './gone.ts';
import { itsOwn } from './made.ts';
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

// value: whose a guest is, by the identity kept of it and the one it has now: the one rule of a delete, of its plan and
// of what a machine shown says. One of which nothing was kept is not proved, read or not.
function standing(kept: string, now: string): Standing {
    if (kept !== '' && now === '') {
        return 'unread';
    }
    const proof = provedBy(kept, now);
    return proof === 'same' ? 'proved' : proof;
}

// value: a guest as a delete judges it: the identity it has now, whose it is, and the mark of a doubt about it.
async function judged(
    context: Context,
    book: Book<Record>,
    opened: Hypervisor,
    { disk = 0, id, name }: Pick<Machine, 'disk' | 'id' | 'name'>,
) {
    const [kept] = await book.get(context, id);
    const now = await identityOf(opened, context, id);
    const guest = now === '' ? await stamped(context, opened, id) : now;
    return {
        mark: doubtOf(id, name, kept?.made ?? '', guest, String(disk)),
        now,
        proof: standing(kept?.guest ?? '', now),
    };
}

// invariant: a guest whose identity is the one kept is deleted. One of another identity never is, whatever is typed. One
// nothing can tell, as a machine made before identities were kept, goes only once a person typed its name for the guest
// they were shown, here or at the terminal of a paired Mac, so neither a clean-up, a night nor a script takes it. It
// answers the identity the hypervisor checks again as it deletes.
async function owned(
    context: Context,
    host: Deleting,
    opened: Hypervisor,
    { disk = 0, id, name }: Machine,
): Promise<string | undefined> {
    const { mark, now, proof } = await judged(context, host.book, opened, { disk, id, name });
    if (proof === 'other') {
        throw strange.of(name);
    }
    const question =
        proof === 'proved'
            ? changed.asking(name, mark)
            : unproved.asking(doubtful(name, disk), mark);
    worded(context, question, [name, id]);
    return now === '' ? undefined : now;
}

// value: whose the guest of a machine is, for a plan and for a machine shown, which change nothing: two looks at its
// files and a read of its mark, no command of Tart.
export async function proofOf(
    host: Pick<Deleting, 'book' | 'open'>,
    context: Context,
    machine: Machine,
): Promise<Judged> {
    const { mark, proof } = await judged(context, host.book, await host.open(context), machine);
    return { proof, ...(proof === 'unproved' || proof === 'unread' ? { doubt: mark } : {}) };
}

// invariant: the word given for a doubt is the name or the id of the machine, for the guest it was asked about alone. A
// proved guest needs none.
function worded(context: Context, question: FailureError, names: readonly string[]): void {
    const word = names.map((name) => answered(context, name)).find((one) => one !== '') ?? '';
    const needed = answered(context) !== '' || question.mode.code === unproved.code;
    if (needed && word !== question.seen) {
        throw question;
    }
}

// value: what tells one guest from the next where its identity cannot be read.
async function stamped(context: Context, opened: Hypervisor, id: string): Promise<string> {
    return (await opened.stamp?.(context, id).catch(() => undefined)) ?? '';
}

// invariant: only a stopped guest can be deleted. Its record stays until the guest is gone, and goes alone when the
// guest already is. One not made yet answers the fetch of its image that goes on without it.
export async function deleted(
    host: Deleting,
    context: Context,
    name: string,
): Promise<Left | undefined> {
    const fleet = await host.machines(context);
    const here = guestNamed(fleet, name);
    const left = here === undefined ? await goneOf(host, context, name) : undefined;
    const machine = here ?? left?.machine;
    if (machine === undefined) {
        throw noMachine.of(name);
    }
    deletable(machine);
    await itsOwn(context, host.book, machine);
    const forget = await forgettable(context, host.book, machine, host.forget);
    let fetching: Left | undefined;
    if (machine.state === 'not-made') {
        fetching = await unclaimed(context, host.book, machine.id);
    } else {
        const opened = await host.open(context);
        const identity = await owned(context, host, opened, machine);
        await host.benches.beforeDelete(context, name);
        await opened.delete(context, name, identity).catch((error: unknown) => {
            throw is(error, active) ? running.of(name) : error;
        });
        await host.book.delete(context, name);
    }
    await forget();
    return fetching;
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
