import type { Secret } from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: one secret as vault.list answers it (packages/core/engine/vault/contract/listing.ts, `VaultRow`), read for its name, its
// value: kind, the machines it is granted to and what became of its copy in each, and for nothing else.
type Copy = { readonly copy: string; readonly machine: string };
type Row = {
    readonly copies: readonly Copy[];
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
    readonly next?: string;
};

function copyOf(value: unknown): Copy | undefined {
    const [machine, copy] = [textOf(value, 'machine'), textOf(value, 'copy')];
    return machine === undefined || copy === undefined ? undefined : { copy, machine };
}

function rowOf(value: unknown): Row | undefined {
    const [name, kind] = [textOf(value, 'name'), textOf(value, 'kind')];
    const next = textOf(value, 'next');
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
              ...(next === undefined ? {} : { next }),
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

// value: what a person does, as a sentence of the window, with no backtick.
function sentence(next: string): string {
    const plain = next.replaceAll('`', '');
    return `${plain.charAt(0).toUpperCase()}${plain.slice(1)}.`;
}

// value: a removal cut short (`VaultUnfinished` of the same contract): the secret, and what a person does to finish it.
type Cut = { readonly name: string; readonly unfinished: string };

function cutOf(value: unknown): Cut | undefined {
    const [name, next] = [textOf(value, 'name'), textOf(value, 'next')];
    return name === undefined || next === undefined
        ? undefined
        : { name, unfinished: sentence(next) };
}

// invariant: a secret leaves this adapter as a name, a kind, what became of its copy and an unserved purpose, each written here field by field:
// invariant: whatever else an answer carries beside them is never copied, so no value can cross into the window's
// invariant: model. `granted` names the machines a secret is given to; this device, which keeps them, reads them all, and
// invariant: the removals not finished whose secret the vault no longer holds, which no machine is granted.
export function secretsOf(
    answer: unknown,
    machine: readonly string[] | undefined,
): readonly Secret[] | undefined {
    const rows = everyOf(isObject(answer) ? answer.secrets : undefined, rowOf);
    const cuts = everyOf(isObject(answer) ? answer.unfinished : undefined, cutOf) ?? [];
    const cut = ({ name, next }: Row): Pick<Secret, 'unfinished'> => {
        const found = cuts.find((one) => one.name === name)?.unfinished;
        const said = found ?? (next === undefined ? undefined : sentence(next));
        return said === undefined ? {} : { unfinished: said };
    };
    if (rows === undefined) {
        return undefined;
    }
    const kept: readonly Secret[] = rows
        .filter((row) => machine === undefined || machine.some((one) => row.granted.includes(one)))
        .map((row) => ({
            ...heldOf(row, machine),
            ...cut(row),
            kind: row.kind,
            name: row.name,
            purpose: UNSERVED,
        }));
    const alone = cuts.filter(({ name }) => rows.every((row) => row.name !== name));
    return machine === undefined
        ? [...kept, ...alone.map((one) => ({ ...one, purpose: UNSERVED }))]
        : kept;
}
