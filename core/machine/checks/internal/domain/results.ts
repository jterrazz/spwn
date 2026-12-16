import { byBytes } from '../../../../kernel/call/json.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { row } from '../../../overview/contract/rows.ts';
import type { Row } from '../../../overview/contract/rows.ts';
import type { Checked } from '../../contract/checks.ts';

export type Saved = {
    readonly at: string;
    readonly machinefile: string;
    readonly rows: readonly Row[];
    readonly observed: Readonly<Record<string, string>>;
};
export const saved = wire.document('SavedChecks', {
    at: wire.text(),
    machinefile: wire.text(),
    rows: wire.list(row),
    observed: wire.map(wire.text()),
});

// invariant: an observation belongs to one file and one expected value. A listing filters the
// rows and dates together. An atomic partial update applies this same rule before merging.
export function matching(
    previous: Saved | undefined,
    machinefile: string,
    expected: ReadonlyMap<string, string>,
): Saved | undefined {
    if (previous?.machinefile !== machinefile) {
        return undefined;
    }
    const rows = previous.rows.filter(
        (one) => one.want !== undefined && expected.get(one.item) === one.want,
    );
    if (rows.length === previous.rows.length) {
        return previous;
    }
    if (rows.length === 0) {
        return undefined;
    }
    const names = new Set(rows.map((one) => one.item));
    const observed = Object.fromEntries(
        Object.entries(previous.observed).filter(([item]) => names.has(item)),
    );
    return { ...previous, rows, observed };
}

// invariant: a full run drops retired checks. A partial run dates only its own row and never inherits another file's results.
export function merged(
    previous: Saved | undefined,
    answer: Checked,
    machinefile: string,
    only: null | string,
): Saved {
    const { at, rows } = answer;
    const fresh = Object.fromEntries(rows.map((one) => [one.item, at]));
    if (only === null || previous === undefined) {
        return { at, machinefile, rows, observed: fresh };
    }
    const others = previous.rows.filter((one) => one.item !== only);
    return {
        at,
        machinefile,
        rows: [...others, ...rows].toSorted((a, b) => byBytes(a.item, b.item)),
        observed: { ...previous.observed, ...fresh },
    };
}
