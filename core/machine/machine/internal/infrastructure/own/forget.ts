import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { noMachine } from '../../../contract/modes.ts';
import type { Machine } from '../../domain/machine.ts';
import { creationIn, written } from './record.ts';
import type { Record } from './record.ts';

// value: what a delete asks once its machine is gone: every record the program keeps about its creation forgotten, and
// a warning told the owner, its title and its line, when that fails.
export type Forgetting = {
    readonly forget: (context: Context, creation: string) => Promise<void>;
    readonly warn?: ((title: string, body: string) => void) | undefined;
};

// invariant: the creation of a record whose machine is gone is forgotten (plan amendments 202 and 206); a failure to
// forget is told the owner as a warning and never thrown, since the machine is gone. No record, or a host with no
// forgetting, forgets nothing.
export async function forgetOf(
    context: Context,
    kept: Record | undefined,
    given: Forgetting | undefined,
): Promise<void> {
    if (kept === undefined || given === undefined) {
        return;
    }
    try {
        await given.forget(context, creationIn(kept));
    } catch (error) {
        const cause = error instanceof Error ? error.message : String(error);
        given.warn?.(
            `${kept.name} deleted, some of its records kept`,
            `what Spwn kept about it could not all be forgotten: ${cause}`,
        );
    }
}

// invariant: the creation is read from the machine's record before the machine is deleted, and forgotten once it is
// gone, as `forgetOf` says.
export async function forgettable(
    context: Context,
    book: Book<Record>,
    machine: Pick<Machine, 'id'>,
    given: Forgetting | undefined,
): Promise<() => Promise<void>> {
    const [kept] = await book.get(context, machine.id);
    return async () => {
        await forgetOf(context, kept, given);
    };
}

// value: the creation of a machine as its record says; empty when no record does.
export async function creationHeld(
    host: { readonly book: Book<Record> },
    context: Context,
    id: string,
): Promise<string> {
    const [kept] = await host.book.get(context, id);
    return kept === undefined ? '' : creationIn(kept);
}

// invariant: a retained guest loses only the marker that allowed cleanup to select it.
export async function retain(context: Context, book: Book<Record>, id: string): Promise<void> {
    await book.amend(context, id, (kept) => {
        if (!kept) {
            throw noMachine.of(id);
        }
        return written({ ...kept, ephemeral: false });
    });
}
