import { needsRow, noRow } from '../../contract/modes.ts';
import type { Keyed, Owners } from './planning.ts';

export type Selection = { readonly only: readonly string[]; readonly total: number };

type Picked = {
    readonly keys: readonly Keyed[];
    readonly selection?: Selection;
    readonly missing?: string;
};

// invariant: the unit of selection is the whole key, including its removals, carry and record.
// A key without work needs no approval and cannot be selected to advance its record.
export function picked(all: readonly Keyed[], only: null | string, owners: Owners): Picked {
    if (only === null) {
        return { keys: all };
    }
    const rows = all.filter((row) => row.steps.length + row.removes.length > 0);
    const available = new Set(rows.map((row) => row.key));
    const selected = new Set<string>();
    for (const id of only.split(',')) {
        if (id === '' || !available.has(id) || selected.has(id)) {
            throw noRow.of(id === '' ? only : id);
        }
        selected.add(id);
    }
    const selection = { only: [...selected], total: rows.length };
    const missing: string[] = [];
    const keys = rows
        .filter((row) => selected.has(row.key))
        .map((row) => {
            const needs = (owners.waits.get(row.key) ?? [])
                .filter((name) => available.has(name) && !selected.has(name))
                .map((name) => `${row.key} needs ${name}`);
            missing.push(...needs);
            return needs.length === 0
                ? row
                : { ...row, notices: [...(row.notices ?? []), ...needs] };
        });
    return { keys, selection, ...(missing.length === 0 ? {} : { missing: missing.join('; ') }) };
}

export function requiredRows(pick: Picked): void {
    if (pick.missing !== undefined) {
        throw needsRow.of(pick.missing);
    }
}
