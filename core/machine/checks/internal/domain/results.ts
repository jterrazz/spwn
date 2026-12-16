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

// invariant: a full run drops retired checks. A partial run dates only its own row and never inherits another file's results.
export function merged(
    previous: Saved | undefined,
    answer: Checked,
    machinefile: string,
    only: null | string,
): Saved {
    const { at, rows } = answer;
    const fresh = Object.fromEntries(rows.map((one) => [one.item, at]));
    if (only === null || previous?.machinefile !== machinefile) {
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
