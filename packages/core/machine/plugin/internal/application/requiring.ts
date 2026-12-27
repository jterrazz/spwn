import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { root, signOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { providerOf, sameName } from '../domain/providers/registry.ts';
import { same, shared } from '../domain/record.ts';
import { asked, names } from '../domain/steps.ts';
import { inventoryOf } from './held.ts';
import { heldBefore } from './receipts.ts';
import { legacy } from './saying.ts';

// value: a plugin of a plan with an app, and the method chosen for the machine.
type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly runs: string;
    readonly source: string;
};

// value: what an install of a plugin still asks of its manager, the record it begins, and how each name stands.
type Requirements = {
    readonly record?: Install;
    readonly method?: Method;
    readonly fresh?: (name: string) => boolean;
    readonly there?: (name: string) => boolean;
    // value: whether a version the plugin's manager does not hold for Spwn or its owner's files is there all the same.
    readonly loose?: (name: string, version: string) => boolean;
    readonly left: readonly string[];
};

// invariant: what takes a script back is recorded as its install is planned, words and rights, so no later file of the
// Library changes what a removal runs.
function recordedOf(app: App, method: Method): Pick<Install, 'removal' | 'sign'> {
    const { removal: script } = method;
    const sign = signOf(method);
    return {
        ...(script === undefined ? {} : { removal: { root: root(app, method), script } }),
        ...(sign === undefined ? {} : { sign }),
    };
}

// value: what a way that installs no package by its name asks: its step, and the record of a script.
function nameless(
    app: App,
    method: Method,
    base: Pick<Install, 'machine' | 'plugin' | 'runs' | 'source' | 'way'>,
): Requirements {
    return base.way === 'script' && method.script
        ? {
              record: {
                  ...base,
                  ...recordedOf(app, method),
                  added: [],
                  begun: true,
                  names: [asked(method.script)],
              },
              method,
              left: [],
          }
        : { method, left: [] };
}

// value: whether a tool there, of a manager that lists its own globals, has no receipt on the plugin's own record: it is
// another plugin's, so the plugin asks nothing of the manager and shares it.
function sharing(by: string, at: Install | undefined, required: readonly string[]): boolean {
    const own =
        at?.receipts?.some((one) => required.some((name) => sameName(by, one.name, name))) === true;
    return providerOf(by)?.globals !== undefined && !own;
}

export async function requirements(
    context: Context,
    machine: Machine,
    one: Apped,
    given: {
        readonly at: Install | undefined;
        readonly brought: ReadonlySet<string>;
        readonly earlier: readonly Install[];
        readonly plans: boolean;
    },
): Promise<Requirements> {
    const { at, brought, earlier, plans } = given;
    const { method } = one;
    const by = way(method);
    const required = names(method);
    const { name: plugin, runs, source } = one;
    const base = { machine: machine.name(), plugin, runs, source, way: by };
    if (required.length === 0) {
        return plans ? nameless(one.app, method, base) : { left: [] };
    }
    const record = { added: [], ...at, ...base, names: required };
    const left = legacy(at);
    const inventory =
        by !== 'apt' && brought.has(by) ? undefined : await inventoryOf(context, machine, by);
    const retry = at !== undefined && same(at, one);
    const missing = required.filter((name) => inventory?.installed(name) !== true);
    if (retry && missing.length === 0) {
        return { record, left };
    }
    const before = heldBefore(record, at, inventory);
    if (missing.length === 0 && sharing(by, at, required)) {
        return { record: { ...record, before, begun: true }, left };
    }
    const planned = shared(record, earlier);
    return {
        method: retry ? { ...method, names: missing } : method,
        record: { ...record, before, begun: true },
        ...(inventory
            ? {
                  fresh: (name: string) => !planned(name) && !inventory.known(name),
                  there: inventory.installed,
                  loose: (name: string, version: string) =>
                      providerOf(by)?.globals?.there !== undefined &&
                      !inventory.installed(name) &&
                      !planned(name) &&
                      inventory.known(name, version),
              }
            : {}),
        left,
    };
}
