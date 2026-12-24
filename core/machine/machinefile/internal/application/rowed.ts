import { comparing, leavingUnread } from '../../../../extension/filed.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { pasted } from '../../../../kernel/command/pasted.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, check, item, verdictOf } from '../../../overview/contract/rows.ts';
import type { Row } from '../../../overview/contract/rows.ts';
import type { Listing } from '../../contract/documents.ts';
import type { Judges } from './gateway/judges.ts';
import { errorOf, flat } from './planning.ts';
import type { Keyed } from './planning.ts';

// value: the kind of a row that is a key of the file, one whose plan would change the machine.
const keyRow = 'key';

// invariant: the keys whose plan would change the machine, and why a person would be refused that plan: a line that
// cannot be read is said, and the keys beside it are read as a night reads them.
export async function changingOf(
    context: Context,
    planned: (context: Context) => Promise<readonly Keyed[]>,
): Promise<{ readonly changing: readonly string[]; readonly refused?: string }> {
    const read = async (asked: Context): Promise<readonly string[]> => [
        ...new Set(flat(await planned(asked)).map((one) => one.key)),
    ];
    try {
        return { changing: await read(comparing(context)) };
    } catch (error) {
        const changing = await read(leavingUnread(comparing(context))).catch(() => []);
        return { changing, refused: errorOf(error).message };
    }
}

// invariant: a differing overview item already accounts for plugin drift and a differing check for checks.
// Only the keys absent from those differences need their own rows. Unread rows remain counted separately.
function represented(rows: readonly Row[]): Set<string> {
    const keys = new Set<string>();
    for (const row of rows) {
        if (verdictOf([row]).differ === 0) {
            continue;
        }
        if (row.kind === item) {
            keys.add('plugins');
            keys.add('packs');
        } else if (row.kind === check) {
            keys.add('checks');
        } else if (row.kind === keyRow) {
            keys.add(row.item);
        }
    }
    return keys;
}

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
    const covered = represented(judged.rows);
    const on = machine.name() === thisMac ? '' : ` --on ${pasted(machine.name())}`;
    const keyed: readonly Row[] = changing
        .filter((key) => !covered.has(key))
        .map((key) => ({
            fix: `${program} machinefile apply${on}`,
            item: key,
            kind: keyRow,
            state: changed,
            why: 'its plan would change the machine',
        }));
    const rows = [...judged.rows, ...keyed];
    const verdict = verdictOf(rows);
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
