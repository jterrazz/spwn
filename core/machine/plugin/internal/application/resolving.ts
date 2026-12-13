import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as declared } from '../../../../kernel/failure/failure.ts';
import type { App, Manifest } from '../../../../plugin/manifest.ts';
import { noManager } from '../../contract/modes.ts';
import { entries, fits, resolve, unruled } from '../domain/method.ts';
import type { Method, Policy, System } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import type { Library } from './gateway/gateway.ts';

function failureOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

// value: the policy a plan reads its managers by: the chain's order and denials, and the pin of each plugin a file
// pins, by its Library name; none for a plan no Machinefile asks.
export type Policies = {
    readonly prefer: readonly string[];
    readonly deny: readonly string[];
    readonly pins: ReadonlyMap<string, { readonly via?: string; readonly version?: string }>;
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

// value: what a resolution of one plugin reads besides its app: the machine it is read on, its system, the policy,
// the managers the plugins its plan names bring, and the manager each recorded plugin was installed by.
export type Resolving = {
    readonly machine: Machine;
    readonly system: System;
    readonly policies: Policies | undefined;
    readonly named: readonly string[];
    readonly recorded: ReadonlyMap<string, string>;
};

// value: the managers of an app's ways for the system that answer their own read on the machine, as the user.
async function seenOn(context: Context, app: App, given: Resolving): Promise<readonly string[]> {
    const found: string[] = [];
    for (const one of entries(app).filter((each) => fits(each, given.system))) {
        const detect = providerOf(one.manager)?.detect ?? [];
        const ran =
            detect.length === 0 || found.includes(one.manager)
                ? undefined
                : await given.machine.run(context, ...detect).catch(() => undefined);
        if (ran?.exit === 0) {
            found.push(one.manager);
        }
    }
    return found;
}

// invariant: a manager no file names, which the system does not give, is looked for on the machine only when the
// resolution would otherwise refuse: each candidate's own read (`bun --version`), as the user; one that answers is
// on the machine, and the resolution is asked again with it.
async function resolved(
    context: Context,
    name: string,
    manifest: Manifest,
    given: Resolving,
): Promise<readonly [Method, boolean]> {
    const app = manifest.app ?? {};
    const facts = { held: given.recorded.get(name), named: given.named, system: given.system };
    const policy = policyOf(name, given.policies);
    try {
        return [resolve(name, app, facts, policy).method, false];
    } catch (error) {
        if (declared(error)?.mode !== noManager) {
            throw error;
        }
        const found = await seenOn(context, app, given);
        if (found.length === 0) {
            throw error;
        }
        const system = { ...given.system, ways: [...given.system.ways, ...found] };
        const { method } = resolve(name, app, { ...facts, system }, policy);
        return [method, found.includes(method.manager)];
    }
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
        const [method, seen] = await resolved(context, name, manifest, given);
        return { manifest, method, seen, source };
    } catch (error) {
        return { failure: failureOf(error), held: true };
    }
}
