import type { Machine } from '../../../../extension/machine.ts';
import type { Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { again, begin } from '../domain/record.ts';
import type { Record } from '../domain/record.ts';
import { asked, names } from '../domain/steps.ts';
import type { inventories, Inventory } from './held.ts';

type Apped = {
    readonly name: string;
    readonly method: Method;
    readonly source: string;
};

export function recordOf(install: Install): Record {
    return { added: install.added, names: install.names, plugin: install.plugin };
}

// invariant: after a partial settlement, retry incomplete requirements. A killed
// guard can leave all additions tentative without any settlement read.
function retry(one: Apped, at: Install | undefined, inventory: Inventory | undefined): Method {
    if (at?.begun !== true || at.source !== one.source || inventory === undefined) {
        return one.method;
    }
    const missing = names(one.method).filter((name) => !inventory.installed(name));
    const partial = missing.some((name) => !at.added.includes(name) || inventory.known(name));
    return partial ? { ...one.method, names: missing } : one.method;
}

// invariant: earlier owner names stay protected even if displaced during a failed
// install. A deferred method establishes ownership when its manager becomes readable.
export async function begun(
    machine: Machine,
    one: Apped,
    at: Install | undefined,
    against: {
        readonly inventory: ReturnType<typeof inventories>;
        readonly brought: ReadonlySet<string>;
    },
): Promise<{ readonly record?: Install; readonly method: Method }> {
    const by = way(one.method);
    const base = {
        begun: true,
        machine: machine.name(),
        plugin: one.name,
        source: one.source,
        way: by,
    };
    const { script } = one.method;
    if (by === 'script' && script !== undefined) {
        return { method: one.method, record: { ...base, added: [], names: [asked(script)] } };
    }
    const asking = names(one.method);
    if (asking.length === 0) {
        return { method: one.method };
    }
    const deferred = by !== 'apt' && against.brought.has(by);
    const inventory = deferred ? undefined : await against.inventory(by);
    const record = begin(
        one.name,
        asking,
        (name) => inventory?.known(name) !== false || at?.names.includes(name) === true,
    );
    const whole = at === undefined ? record : again(recordOf(at), record);
    const versions = (at?.versions ?? []).filter((each) => whole.names.includes(each.name));
    return {
        method: retry(one, at, inventory),
        record: {
            ...base,
            added: whole.added,
            names: whole.names,
            ...(versions.length === 0 ? {} : { versions }),
        },
    };
}
