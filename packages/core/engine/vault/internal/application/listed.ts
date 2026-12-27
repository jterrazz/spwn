import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureIn } from '../../../../kernel/failure/failure.ts';
import { bookUnread } from '../../contract/modes.ts';
import type { Copy, Listing, Unfinished } from '../../contract/vault.ts';
import type { Book } from '../domain/book.ts';
import { grantedBefore, grantedNow } from './access.ts';
import type { Machines } from './access.ts';
import type { Handing } from './handing.ts';
import type { Items } from './items.ts';
import { rowOf } from './store.ts';
import { approvedBefore, gone, resting, stoppedWith, takenBack, unfinishedNext } from './told.ts';

// value: what became of a copy whose removal was cut short. No start hands it again, so what is not there now is gone.
const removed: ReadonlyMap<string, string> = new Map([
    [gone, takenBack],
    [resting, stoppedWith],
]);

function afterRemoval({ copy, machine }: Copy): Copy {
    return { copy: removed.get(copy) ?? copy, machine };
}

// value: a removal to finish: the machines that hold a copy still, or could not be read, and what ends it.
function unfinished(name: string, copies: readonly Copy[]): Unfinished {
    const left = copies.filter(({ copy }) => copy !== takenBack && copy !== stoppedWith);
    const next = unfinishedNext(name, left);
    return left.length === 0 ? { name, next } : { copies: left, name, next };
}

// invariant: a book that cannot be read hides no removal cut short: the refusal of its listing names each one too, and
// the listing says how to finish it once the book is set aside.
export async function unlisted(items: Items, context: Context, error: unknown): Promise<unknown> {
    const refusal = failureIn(error);
    if (refusal?.mode !== bookUnread) {
        return error;
    }
    const cut = await items.unfinished(context);
    return cut.length === 0
        ? refusal
        : refusal.adding(`a removal is not finished either: ${cut.join(', ')}`);
}

// invariant: a removal cut short is said by its name whatever is left of it: its mark alone once the book let it go, or
// its entry too, whose copies are never said to be given again.
export async function listed(
    from: { readonly given: Machines; readonly handing: Handing; readonly items: Items },
    context: Context,
    book: Book,
): Promise<Listing> {
    const cut = await from.items.unfinished(context);
    const rows = await Promise.all(
        book.secrets.map(async (entry) => {
            const before = await grantedBefore(from.given, context, entry.granted);
            return {
                ...rowOf(entry),
                granted: await grantedNow(from.given, context, entry.granted),
                ...(before.length === 0 ? {} : { next: approvedBefore(entry.name, before) }),
            };
        }),
    );
    const held = await from.handing.held(
        context,
        rows.map(({ granted, name }) => ({ machines: granted, secret: name })),
    );
    const secrets = rows.map((row, at) => {
        const { copies, ...rest } = held[at] ?? {};
        const said = cut.includes(row.name) ? copies?.map(afterRemoval) : copies;
        return { ...row, ...rest, ...(said === undefined ? {} : { copies: said }) };
    });
    const left = cut.map((name) =>
        unfinished(name, secrets.find((row) => row.name === name)?.copies ?? []),
    );
    return left.length === 0 ? { secrets } : { secrets, unfinished: left };
}
