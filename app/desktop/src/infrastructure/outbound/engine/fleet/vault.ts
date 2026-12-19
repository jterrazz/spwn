import type { Secret } from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: one secret as vault.list answers it (core/engine/vault/contract/vault.ts, `VaultRow`), read for its name, its
// value: kind and the machines it is granted to, and for nothing else.
type Row = { readonly granted: readonly string[]; readonly kind: string; readonly name: string };

function rowOf(value: unknown): Row | undefined {
    const [name, kind] = [textOf(value, 'name'), textOf(value, 'kind')];
    const granted = everyOf(isObject(value) ? value.granted : undefined, (one) =>
        typeof one === 'string' ? one : undefined,
    );
    return name === undefined || kind === undefined || granted === undefined
        ? undefined
        : { granted, kind, name };
}

// invariant: a secret leaves this adapter as a name, a kind and an unserved purpose, each written here field by field:
// invariant: whatever else an answer carries beside them is never copied, so no value can cross into the window's
// invariant: model. `granted` names the machines a secret is given to; this device, which keeps them, reads them all.
export function secretsOf(
    answer: unknown,
    machine: readonly string[] | undefined,
): readonly Secret[] | undefined {
    const rows = everyOf(isObject(answer) ? answer.secrets : undefined, rowOf);
    return rows
        ?.filter((row) => machine === undefined || machine.some((one) => row.granted.includes(one)))
        .map((row) => ({ kind: row.kind, name: row.name, purpose: UNSERVED }));
}
