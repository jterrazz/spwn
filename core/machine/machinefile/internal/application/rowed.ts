import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, verdictOf } from '../../../overview/contract/rows.ts';
import type { Row } from '../../../overview/contract/rows.ts';
import type { Listing } from '../../contract/documents.ts';
import type { Judges } from './gateway/judges.ts';

// value: the kind of a row that is a key of the file, one whose plan would change the machine.
const keyRow = 'key';

// invariant: a listing of a machine that follows a file carries the rows of the machine and their verdict, as the
// overview judges them, read whether the file's plan is refused or not; the read runs reads alone. A file the machine
// does not match is never said in order (E2E-FIX-A #14): when no row the overview reads differs, each key whose plan
// would change the machine, a setting among them, is a row of its own, changed, and the verdict counts it; and a file
// whose rows differ never matches, though its plan changes nothing. With no reader handed, or rows that could not be read at all, the listing is answered as it was: never a refusal of it.
export async function rowed(
    judges: Judges | undefined,
    context: Context,
    machine: Machine,
    listed: readonly [listing: Listing, changing: readonly string[]],
): Promise<Listing> {
    const [listing, changing] = listed;
    if (judges === undefined || listing.files.length === 0) {
        return listing;
    }
    const judged = await judges(context, machine).catch(() => undefined);
    if (judged === undefined) {
        return listing;
    }
    const keyed: readonly Row[] =
        judged.verdict.differ > 0
            ? []
            : changing.map((key) => ({
                  fix: 'machinefile apply',
                  item: key,
                  kind: keyRow,
                  state: changed,
                  why: 'its plan would change the machine',
              }));
    const rows = [...judged.rows, ...keyed];
    const verdict = keyed.length === 0 ? judged.verdict : verdictOf(rows);
    return {
        ...listing,
        files: listing.files.map((file) => ({
            ...file,
            matches: file.matches && verdict.differ === 0,
            rows,
            verdict,
        })),
    };
}
