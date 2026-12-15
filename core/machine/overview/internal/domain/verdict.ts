import { asExpected, present, unknown } from '../../contract/rows.ts';
import type { Row, Verdict } from '../../contract/rows.ts';

// value: whether a row is as its file asks: an item held as asked, a check that reads the value expected.
function inOrder(row: Row): boolean {
    return row.state === present || row.state === asExpected;
}

// invariant: the verdict is a count and nothing else. A row that could not be read is never counted as one that
// differs, and never lets the machine be said in order: what nobody read is said not read.
export function verdictOf(rows: readonly Row[]): Verdict {
    const unread = rows.filter((row) => row.state === unknown).length;
    const differ = rows.filter((row) => !inOrder(row) && row.state !== unknown).length;
    if (differ > 0) {
        return { differ, says: `${differ} differ`, unread };
    }
    return { differ, says: unread > 0 ? `${unread} not read` : 'In order', unread };
}
