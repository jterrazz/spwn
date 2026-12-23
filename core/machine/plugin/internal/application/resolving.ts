import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as declared } from '../../../../kernel/failure/failure.ts';
import type { App, InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import { noManager, noMethod } from '../../contract/modes.ts';
import { always, entries, fits } from '../domain/method.ts';
import type { Method, System } from '../domain/method.ts';
import { listsName, providerOf } from '../domain/providers/registry.ts';
import { resolve, unruled } from '../domain/resolution.ts';
import type { Bringers, Facts, Policy, Resolution } from '../domain/resolution.ts';
import type { Library } from './gateway/gateway.ts';
import { handHeld, installable, installedOn, seenBy } from './held.ts';
import { listing } from './listed.ts';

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
    readonly accounts?: readonly string[];
};

function policyOf(name: string, policies: Policies | undefined): Policy {
    if (policies === undefined) {
        return unruled;
    }
    const { deny, pins, prefer } = policies;
    return { deny, prefer, ...pins.get(name) };
}

// value: what a resolution of one plugin reads besides its app: the machine it is read on, its system, the policy, the
// managers the plugins its plan names bring, read once and only when a resolution would bring a manager, the manager
// each recorded plugin was installed by, and what the machine answered of each manager and of the globals of each,
// each read once per plan, with the managers that are there and fail (`failing`).
export type Resolving = {
    readonly machine: Machine;
    readonly system: System;
    readonly policies: Policies | undefined;
    readonly named: () => Promise<readonly string[]>;
    readonly bringers: () => Promise<Bringers>;
    readonly recorded: ReadonlyMap<string, string>;
    readonly seen: Map<string, Promise<boolean>>;
    readonly failing: Set<string>;
    readonly globals: Map<string, Promise<readonly string[]>>;
};

// value: what a plan keeps of the managers it asks, empty at its start.
export function unasked(): Pick<Resolving, 'failing' | 'globals' | 'seen'> {
    return { failing: new Set(), globals: new Map(), seen: new Map() };
}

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
            always(one.manager) ||
            given.system.ways.includes(one.manager) ||
            found.includes(one.manager)
        ) {
            continue;
        }
        const { detect } = provider;
        const answers = await once(given.seen, one.manager, async () => {
            const ran = await given.machine.run(context, ...detect).catch(() => undefined);
            if (ran !== undefined && ran.exit !== 0 && ran.exit !== 127) {
                given.failing.add(one.manager);
            }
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
        const names = await once(given.globals, one.manager, async () =>
            globals.names(await listing(context, given.machine, ...globals.asks)),
        );
        if (one.names.some((name) => listsName(globals, names, name))) {
            return one.manager;
        }
    }
    return undefined;
}

// value: the manager an item is held by: its record's, else that of a manager present whose globals hold it; seen
// for an app neither holds that is seen where it says.
async function heldBy(
    context: Context,
    item: {
        readonly recorded: string | undefined;
        readonly ways: readonly Method[];
        readonly found: readonly string[];
        readonly sign: InstalledIf | undefined;
    },
    given: Resolving,
): Promise<{ readonly held?: string | undefined; readonly seen: boolean }> {
    const held = item.recorded ?? (await globallyHeld(context, item.ways, item.found, given));
    return {
        held,
        seen: held === undefined && (await seenBy(context, item.sign, given.machine)),
    };
}

// value: the resolution of one item by the facts given, the plugins its plan names read only when it would bring a
// manager or refuse, and the Library for the plugin a refusal names.
async function chosen(
    name: string,
    app: App,
    facts: Facts,
    given: Pick<Resolving, 'bringers' | 'named'> & { readonly policy: Policy },
): Promise<Resolution> {
    const tried = (known: Facts): Resolution | undefined => {
        try {
            return resolve(name, app, known, given.policy);
        } catch (error) {
            if (declared(error)?.mode === noManager) {
                return undefined;
            }
            throw error;
        }
    };
    const first = tried(facts);
    if (first?.bootstraps === false) {
        return first;
    }
    const known = { ...facts, named: await given.named() };
    const named = tried(known);
    return (
        named ?? resolve(name, app, { ...known, bringers: await given.bringers() }, given.policy)
    );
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

// invariant: an item neither a record nor a manager's globals hold is resolved once by the policy, then, where the
// system's manager the policy did not pick holds it installed by hand (`handHeld`), again as held by that one, so a
// policy that refused it or picked another keeps it there; otherwise the first resolution stands, or its refusal.
async function sticky(
    context: Context,
    item: {
        readonly name: string;
        readonly app: App;
        readonly ways: readonly Method[];
        readonly facts: Facts;
    },
    given: Resolving & { readonly policy: Policy },
): Promise<Resolution> {
    const { app, facts, name } = item;
    let first: Resolution | undefined;
    let failure: unknown;
    try {
        first = await chosen(name, app, facts, given);
    } catch (error) {
        failure = error;
    }
    const picked = first?.method.manager ?? '';
    const hand =
        facts.held === undefined
            ? await handHeld(context, item.ways, { ...given, picked })
            : undefined;
    if (hand !== undefined) {
        return await chosen(name, app, { ...facts, held: hand }, given);
    }
    if (first === undefined) {
        throw failureOf(failure);
    }
    return first;
}

// invariant: the managers of an item are read off the machine before it is resolved, and the plugins its plan names are
// read for the managers they bring only when the resolution would bring one or refuse, so the verdict never depends on
// the order the plugins are read in. An app that says how it is seen (`installed-if:`) and that no record and no manager's
// globals hold plans no step and requires nothing where it is seen, whatever its `install:` names, so an app installed by
// hand is never installed a second time (ADR-021); not seen, it is resolved by its `install:`, kept by the system's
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
    const sign = app['installed-if'];
    const recorded = given.recorded.get(name);
    if (ways.length === 0 && sign !== undefined) {
        if (await installedOn(context, sign, given.machine)) {
            return { method: undefined, seen: true };
        }
        throw noMethod.of(
            `${name} on ${given.system.os}: it is not on the machine, and it says only how it is seen (\`installed-if:\`): no way of its \`install:\` installs it there`,
        );
    }
    const found = await detected(context, ways, given);
    const system = { ...given.system, ways: [...given.system.ways, ...found] };
    const { held, seen } = await heldBy(context, { found, recorded, sign, ways }, given);
    if (seen) {
        return { method: undefined, seen: true };
    }
    await installable(context, given.machine, held === undefined ? manifest.why : undefined, ways);
    const facts = { failing: given.failing, held, named: [] as readonly string[], system };
    const ruled = { ...given, policy: policyOf(name, given.policies) };
    const { forbidden, method, moves } = await sticky(context, { app, facts, name, ways }, ruled);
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
          readonly runs: string;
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
    const [manifest, found, source, runs] = got;
    if (!found || manifest === undefined) {
        return { found: false };
    }
    if (manifest.app === undefined) {
        return { manifest, method: undefined, runs, source };
    }
    try {
        const { forbidden, method, moves, seen } = await resolved(context, name, manifest, given);
        return { forbidden, manifest, method, moves, runs, seen, source };
    } catch (error) {
        return { failure: failureOf(error), held: true };
    }
}
