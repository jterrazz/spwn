import type { Secret } from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: one secret as vault.list answers it (core/engine/vault/contract/vault.ts, `VaultRow`), read for its name, its
// value: kind, the machines it is granted to and what became of its copy in each, and for nothing else.
type Copy = { readonly copy: string; readonly machine: string };
type Row = {
    readonly copies: readonly Copy[];
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
};

function copyOf(value: unknown): Copy | undefined {
    const [machine, copy] = [textOf(value, 'machine'), textOf(value, 'copy')];
    return machine === undefined || copy === undefined ? undefined : { copy, machine };
}

function rowOf(value: unknown): Row | undefined {
    const [name, kind] = [textOf(value, 'name'), textOf(value, 'kind')];
    const granted = everyOf(isObject(value) ? value.granted : undefined, (one) =>
        typeof one === 'string' ? one : undefined,
    );
    return name === undefined || kind === undefined || granted === undefined
        ? undefined
        : {
              copies: everyOf(isObject(value) ? value.copies : undefined, copyOf) ?? [],
              granted,
              kind,
              name,
          };
}

// value: what became of the copies a place is shown: its own alone for a machine, each by its machine on this device.
function heldOf(row: Row, machine: readonly string[] | undefined): Pick<Secret, 'held'> {
    const said = row.copies.flatMap((one) =>
        machine === undefined
            ? [`${one.machine}: ${one.copy}`]
            : machine.includes(one.machine)
              ? [one.copy]
              : [],
    );
    return said.length === 0 ? {} : { held: said.join(', ') };
}

// invariant: a secret leaves this adapter as a name, a kind, what became of its copy and an unserved purpose, each written here field by field:
// invariant: whatever else an answer carries beside them is never copied, so no value can cross into the window's
// invariant: model. `granted` names the machines a secret is given to; this device, which keeps them, reads them all.
export function secretsOf(
    answer: unknown,
    machine: readonly string[] | undefined,
): readonly Secret[] | undefined {
    const rows = everyOf(isObject(answer) ? answer.secrets : undefined, rowOf);
    return rows
        ?.filter((row) => machine === undefined || machine.some((one) => row.granted.includes(one)))
        .map((row) => ({
            ...heldOf(row, machine),
            kind: row.kind,
            name: row.name,
            purpose: UNSERVED,
        }));
}
