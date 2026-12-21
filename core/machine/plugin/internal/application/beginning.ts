import type { Machine } from '../../../../extension/machine.ts';
import type { Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { transition } from '../domain/record.ts';
import type { Inventory } from '../domain/record.ts';
import { asked, names } from '../domain/steps.ts';
import type { inventories } from './held.ts';

// value: requirements always travel with the attempt, even if a retry has fewer steps.
export type Attempt = {
    readonly record: Install;
    readonly required: readonly string[];
    readonly prior: Install | undefined;
    readonly checking?: boolean;
    readonly deferred?: boolean;
    readonly taking?: readonly string[];
};

export function stage(attempt: Attempt, inventory: Inventory, previous?: readonly string[]) {
    const { record, required } = attempt;
    const next = transition(record, inventory, { kind: 'plan', required, previous });
    const { machine, source, versions, way: by } = record;
    return {
        ...attempt,
        record: {
            machine,
            source,
            way: by,
            ...next.record,
            ...(versions === undefined ? {} : { versions }),
        },
        missing: next.missing,
    };
}

export async function begun(
    machine: Machine,
    one: { readonly name: string; readonly method: Method; readonly source: string },
    prior: Install | undefined,
    against: {
        readonly inventory: ReturnType<typeof inventories>;
        readonly brought: ReadonlySet<string>;
        readonly previous?: Install | undefined;
    },
): Promise<{ readonly attempt?: Attempt; readonly method: Method }> {
    const { method, source, name: plugin } = one;
    const by = way(method);
    const base = { begun: true, machine: machine.name(), plugin, source, way: by };
    const required = names(method);
    if (method.script !== undefined) {
        const record = { ...base, added: [], names: [asked(method.script)] };
        return { method, attempt: { prior, record, required } };
    }
    if (required.length === 0) {
        return { method };
    }
    const record = { names: [], added: [], ...prior, ...base };
    const attempt = { prior, record, required };
    if (by !== 'apt' && against.brought.has(by)) {
        return { method, attempt: { ...attempt, deferred: true } };
    }
    const inventory = await against.inventory(by);
    const planned = stage(
        attempt,
        inventory,
        against.previous?.way === by ? against.previous.added : undefined,
    );
    return retry(method, planned, inventory);
}

function retry(method: Method, planned: ReturnType<typeof stage>, inventory: Inventory) {
    const { prior, missing, record } = planned;
    if (prior?.source !== record.source) {
        return { method, attempt: planned };
    }
    if (prior.begun !== true && missing.length === 0) {
        return { method, attempt: { ...planned, record: prior, checking: true } };
    }
    const partial = missing.some((name) => !prior.added.includes(name) || inventory.known(name));
    return {
        attempt: planned,
        method:
            prior.begun === true && !partial && missing.length > 0
                ? method
                : { ...method, names: missing },
    };
}
