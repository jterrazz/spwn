import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Listing } from '../../contract/documents.ts';
import type { Judges } from './gateway/judges.ts';

// invariant: a listing of a machine that follows a file carries the rows of the machine and their verdict, as the
// overview judges them, read whether the file's plan is refused or not; the read runs reads alone. With no reader
// handed, or rows that could not be read at all, the listing is answered as it was: never a refusal of it.
export async function rowed(
    judges: Judges | undefined,
    context: Context,
    machine: Machine,
    listing: Listing,
): Promise<Listing> {
    if (judges === undefined || listing.files.length === 0) {
        return listing;
    }
    const judged = await judges(context, machine).catch(() => undefined);
    if (judged === undefined) {
        return listing;
    }
    return {
        ...listing,
        files: listing.files.map((file) => ({
            ...file,
            rows: judged.rows,
            verdict: judged.verdict,
        })),
    };
}
