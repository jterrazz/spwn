import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as declared } from '../../../../kernel/failure/failure.ts';
import type { Manifest, Present } from '../../../../plugin/manifest.ts';
import { noManager, noMethod } from '../../contract/modes.ts';
import { entries, fits } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { listsName, providerOf } from '../domain/providers/registry.ts';
import { resolve, unruled } from '../domain/resolution.ts';
import type { Policy, Resolution } from '../domain/resolution.ts';
import type { Library } from './gateway/gateway.ts';
import { heldOf, pathProbe } from './held.ts';

function failureOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

// value: the policy a plan reads its managers by: the chain's order and denials, the pin of each plugin a file pins, by
// its Library name, and the plugins the file names under its other key, read only when asked; none for a plan no
// Machinefile asks.
export type Policies = {
    readonly prefer: readonly string[];
    readonly deny: readonly string[];
    readonly pins: ReadonlyMap<string, { readonly via?: string; readonly version?: string }>;
    readonly files?: () => Promise<readonly string[]>;
};

function policyOf(name: string, policies: Policies | undefined): Policy {
    if (policies === undefined) {
        return unruled;
    }
    const pin = policies.pins.get(name);
    return {
        deny: policies.deny,
        prefer: policies.prefer,
        ...(pin?.via === undefined ? {} : { via: pin.via }),
        ...(pin?.version === undefined ? {} : { version: pin.version }),
    };
}

// value: what a resolution of one plugin reads besides its app: the machine it is read on, its system, the policy, the
// managers the plugins its plan names bring, read once and only when a resolution would bring a manager, the manager
// each recorded plugin was installed by, and what the machine answered of each manager and of the globals of each,
// each read once per plan.
export type Resolving = {
    readonly machine: Machine;
    readonly system: System;
    readonly policies: Policies | undefined;
    readonly named: () => Promise<readonly string[]>;
    readonly recorded: ReadonlyMap<string, string>;
    readonly seen: Map<string, Promise<boolean>>;
    readonly globals: Map<string, Promise<readonly string[]>>;
};

// value: what was read once per plan, kept by its key.
async function once<T>(
    kept: Map<string, Promise<T>>,
    key: string,
    read: () => Promise<T>,
): Promise<T> {
    const held = kept.get(key) ?? read();
    kept.set(key, held);
    return await held;
}

// invariant: before an item is resolved, every candidate manager of it that the system does not give (Bun, uv) is
// looked for on the machine by its own read (`bun --version`), as the user, once per plan: one that answers is on the
// machine, so the resolution sees every manager present at once, and a preferred one present wins over another.
async function detected(
    context: Context,
    ways: readonly Method[],
    given: Resolving,
): Promise<readonly string[]> {
    const found: string[] = [];
    for (const one of ways) {
        const provider = providerOf(one.manager);
        if (
            provider === undefined ||
            provider.home !== undefined ||
            one.manager === 'script' ||
            given.system.ways.includes(one.manager) ||
            found.includes(one.manager)
        ) {
            continue;
        }
        const { detect } = provider;
        const answers = await once(given.seen, one.manager, async () => {
            const ran = await given.machine.run(context, ...detect).catch(() => undefined);
            return ran?.exit === 0;
        });
        if (answers) {
            found.push(one.manager);
        }
    }
    return found;
}

// invariant: an item no record holds is held by a manager that keeps no record (Bun, uv) when that manager, on the
// machine, lists its name among its globals, read once per plan as the user and compared as that manager compares
// names (`listsName`): it then stays there as a recorded one does, and a policy never installs a second copy beside it.
async function globallyHeld(
    context: Context,
    ways: readonly Method[],
    present: readonly string[],
    given: Resolving,
): Promise<string | undefined> {
    for (const one of ways) {
        const globals = providerOf(one.manager)?.globals;
        if (globals === undefined || !present.includes(one.manager)) {
            continue;
        }
        const names = await once(given.globals, one.manager, async () => {
            const ran = await given.machine.run(context, ...globals.asks).catch(() => undefined);
            return ran?.exit === 0 ? globals.names(ran.output) : [];
        });
        if (one.names.some((name) => listsName(globals, names, name))) {
            return one.manager;
        }
    }
    return undefined;
}

// invariant: an app that says how it is seen (`present:`) is seen on the machine, as the user and reading only, by its
// command in one of its folders, by one of its folders alone, or by its command on the user's PATH, each asked of the
// shell named from the root, as the probe of a script's path is (`pathProbe`, plan amendment 204): a command run before
// the owner's consent never takes a `sh` the PATH finds first.
async function presentOn(context: Context, present: Present, machine: Machine): Promise<boolean> {
    const { command, paths } = present;
    const asked =
        paths === undefined
            ? [['/bin/sh', '-c', 'command -v "$1"', 'sh', command ?? '']]
            : paths.map((path) =>
                  command === undefined
                      ? pathProbe('-d', path)
                      : pathProbe('-x', `${path}/${command}`),
              );
    for (const argv of asked) {
        const ran = await machine.run(context, ...argv).catch(() => undefined);
        if (ran?.exit === 0) {
            return true;
        }
    }
    return false;
}

// value: whether an app that says how it is seen is seen on the machine; never one that says nothing of it.
async function seenBy(
    context: Context,
    present: Present | undefined,
    machine: Machine,
): Promise<boolean> {
    return present !== undefined && (await presentOn(context, present, machine));
}

// invariant: an item no record holds is held by a manager that keeps records (apt, Homebrew's formulae or casks) when
// that manager is the system's and, asked as a settle asks it (`heldOf`: `dpkg-query`, `brew list`), already holds
// every name its way installs, read once per plan as the user: installed by hand, the item stays there as a recorded
// one does, and a policy never installs a second copy beside it (decided question 8: a preference never reinstalls a
// machine). A list that cannot be read holds nothing.
async function handHeld(
    context: Context,
    ways: readonly Method[],
    system: System,
    given: Resolving,
): Promise<string | undefined> {
    for (const one of ways) {
        if (
            providerOf(one.manager)?.records !== true ||
            !system.ways.includes(one.manager) ||
            one.names.length === 0
        ) {
            continue;
        }
        const holds = await once(given.seen, `${one.manager} holds ${one.names.join(' ')}`, async () => {
            const held = await heldOf(context, given.machine, one.manager, one.names).catch(
                () => undefined,
            );
            return held !== undefined && one.names.every(held);
        });
        if (holds) {
            return one.manager;
        }
    }
    return undefined;
}

// value: the manager an item is held by: its record's, else that of a manager present whose globals hold it.
async function heldBy(
    context: Context,
    item: {
        readonly recorded: string | undefined;
        readonly ways: readonly Method[];
        readonly found: readonly string[];
    },
    given: Resolving,
): Promise<string | undefined> {
    return item.recorded ?? (await globallyHeld(context, item.ways, item.found, given));
}

// value: what the resolution of one plugin answers: its method, none for an app seen and never installed; whether its
// manager was found on the machine, not given by its system; and the manager the policy now picks for an item kept
// where it was installed, with what in the policy forbids the manager it is kept by.
export type Resolved = {
    readonly method: Method | undefined;
    readonly seen: boolean;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};

// invariant: the managers of an item are read off the machine before it is resolved, and the plugins its plan names are
// read for the managers they bring only when the resolution would bring one or refuse, so the verdict never depends on
// the order the plugins are read in. An app that says how it is seen (`present:`) and that no record and no manager's
// globals hold plans no step and requires nothing where it is seen, whatever its `from:` names, so an app installed by
// hand is never installed a second time (ADR-021); not seen, it is resolved by its `from:`, kept by the system's
// manager whose own list holds it (`handHeld`), and with none for the system it is refused, since no manager of this
// build installs it.
async function resolved(
    context: Context,
    name: string,
    manifest: Manifest,
    given: Resolving,
): Promise<Resolved> {
    const app = manifest.app ?? {};
    const ways = entries(app).filter((each) => fits(each, given.system));
    const { present } = app;
    const recorded = given.recorded.get(name);
    if (ways.length === 0 && present !== undefined) {
        if (await presentOn(context, present, given.machine)) {
            return { method: undefined, seen: true };
        }
        throw noMethod.of(
            `${name} on ${given.system.os}: it is not on the machine, and it says only how it is seen (\`present:\`): no manager of this build installs it before the pkg provider (L2)`,
        );
    }
    const found = await detected(context, ways, given);
    const system = { ...given.system, ways: [...given.system.ways, ...found] };
    const kept = await heldBy(context, { found, recorded, ways }, given);
    if (kept === undefined && (await seenBy(context, present, given.machine))) {
        return { method: undefined, seen: true };
    }
    const held = kept ?? (await handHeld(context, ways, given.system, given));
    const policy = policyOf(name, given.policies);
    const facts = { held, named: [] as readonly string[], system };
    let resolution: Resolution | undefined;
    try {
        resolution = resolve(name, app, facts, policy);
    } catch (error) {
        if (declared(error)?.mode !== noManager) {
            throw error;
        }
    }
    if (resolution === undefined || resolution.bootstraps) {
        resolution = resolve(name, app, { ...facts, named: await given.named() }, policy);
    }
    const { forbidden, method, moves } = resolution;
    return { forbidden, method, moves, seen: found.includes(method.manager) };
}

// value: one plugin as the Library gave it: none held, a failure in reading it or choosing its method, or its
// manifest with the method chosen and the digest of what the Library gave.
export type Loaded =
    | { readonly failure: Error; readonly held: boolean }
    | { readonly found: false }
    | {
          readonly manifest: Manifest;
          readonly method: Method | undefined;
          readonly seen?: boolean;
          readonly moves?: string | undefined;
          readonly forbidden?: string | undefined;
          readonly source: string;
      };

export async function loaded(
    context: Context,
    library: Library,
    name: string,
    given: Resolving,
): Promise<Loaded> {
    let got: Awaited<ReturnType<Library['plugin']>>;
    try {
        got = await library.plugin(context, name);
    } catch (error) {
        return { failure: failureOf(error), held: false };
    }
    const [manifest, found, source] = got;
    if (!found || manifest === undefined) {
        return { found: false };
    }
    if (manifest.app === undefined) {
        return { manifest, method: undefined, source };
    }
    try {
        const { forbidden, method, moves, seen } = await resolved(context, name, manifest, given);
        return { forbidden, manifest, method, moves, seen, source };
    } catch (error) {
        return { failure: failureOf(error), held: true };
    }
}
