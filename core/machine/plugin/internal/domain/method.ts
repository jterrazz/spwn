import { holder } from '../../../../plugin/held.ts';
import type { App, Manifest, Script, Scripted } from '../../../../plugin/manifest.ts';
import { noManager, noMethod, pinnedUnavailable } from '../../contract/modes.ts';
import type { Provider } from '../../contract/provider.ts';
import { providerOf, providers } from './providers/registry.ts';

// value: what the plan reads of the machine to choose a manager: its system, the families it belongs to, and the
// managers it holds, by their keys (`present`): those of the system itself (apt on Debian, Homebrew's two on a Mac
// where brew answers), those a plugin recorded on the machine brings, and the script, always there.
export type System = {
    readonly os: string;
    readonly families: readonly string[];
    readonly ways: readonly string[];
};

// value: one way an app is installed: the manager it is asked of, by its key, the names asked of it, the system it
// is for, what it asks of the machine, and for a script its words and how drift sees it.
export type Method = {
    readonly manager: string;
    readonly names: readonly string[];
    readonly os?: string | undefined;
    readonly family?: string | undefined;
    readonly needs?: readonly 'sudo'[];
    readonly script?: Script;
    readonly creates?: string | undefined;
    readonly check?: string | undefined;
};

// value: the chain's policy over managers, merged from its files and nothing else: its order (`prefer`), the managers
// it never uses (`deny`), and, for one item, the manager it is pinned to (`via`) and the version asked of it.
export type Policy = {
    readonly prefer: readonly string[];
    readonly deny: readonly string[];
    readonly via?: string | undefined;
    readonly version?: string | undefined;
};

export const unruled: Policy = { deny: [], prefer: [] };

// value: what the resolution reads of the machine: its system, the managers it holds, the ones the plan may install
// because a file of it names their plugin, and the manager the item was recorded with, if any.
export type Facts = {
    readonly system: System;
    readonly named: readonly string[];
    readonly held?: string | undefined;
};

function scripted(entry: Scripted): Method {
    const { check, creates, family, needs, os, run, shell, url } = entry;
    return {
        check,
        creates,
        family,
        manager: 'script',
        names: [],
        os,
        ...(needs === undefined ? {} : { needs }),
        script: {
            ...(run === undefined ? {} : { run }),
            ...(url === undefined ? {} : { url }),
            ...(shell === undefined ? {} : { shell }),
        },
    };
}

function packaged(manager: string, names: readonly string[]): Method {
    const runs = providerOf(manager)?.runs;
    const os = runs?.os.length === 1 ? runs.os[0] : undefined;
    return { family: runs?.family, manager, names, os };
}

// value: every way an app names under `from:`, one per package manager and one per script, in the registry's order:
// the order `from:` is written in means nothing.
export function entries(app: App): readonly Method[] {
    const from = app.from ?? {};
    const named: Method[] = [];
    if (from.apt !== undefined) {
        named.push(packaged('apt', from.apt));
    }
    for (const key of ['brew', 'cask', 'bun', 'uv'] as const) {
        const name = from[key];
        if (name !== undefined) {
            named.push(packaged(key, [name]));
        }
    }
    named.push(...(from.script ?? []).map(scripted));
    return named;
}

// invariant: a way is for a system when it names none, names that system, or names a family it belongs to.
export function fits(method: Method, system: System): boolean {
    if (method.os !== undefined) {
        return method.os === system.os;
    }
    if (method.family !== undefined) {
        return system.families.includes(method.family);
    }
    return true;
}

// value: the way of a method: the key of its manager.
export function way(method: Method): string {
    return method.manager;
}

// value: whether a way is one of Homebrew's, a cask or a formula.
export function brewed(given: string): boolean {
    return given === 'cask' || given === 'brew';
}

// invariant: a method installs as root when its app or it says `needs: sudo`, or when its manager installs as root
// (apt); its steps are then admin steps.
export function root(given: App, how: Pick<Method, 'manager' | 'needs'>): boolean {
    return (
        (given.needs ?? []).includes('sudo') ||
        (how.needs ?? []).includes('sudo') ||
        providerOf(how.manager)?.can.root === 'install'
    );
}

// value: one candidate of a resolution and why it won or fell, as `explain` and a refusal say it.
export type Candidate = { readonly manager: string; readonly why: string };

// value: what a resolution answers: the way chosen, whether its manager is installed by the same plan, and every
// candidate with its reason.
export type Resolution = {
    readonly method: Method;
    readonly bootstraps: boolean;
    readonly candidates: readonly Candidate[];
};

function rankOf(key: string, prefer: readonly string[]): readonly [number, number, string] {
    const at = prefer.indexOf(key);
    return [at === -1 ? prefer.length : at, providerOf(key)?.rank ?? 100, key];
}

function before(prefer: readonly string[]): (a: Method, b: Method) => number {
    return (a, b) => {
        const [one, other] = [rankOf(a.manager, prefer), rankOf(b.manager, prefer)];
        return one[0] - other[0] || one[1] - other[1] || (one[2] < other[2] ? -1 : one[2] > other[2] ? 1 : 0);
    };
}

function runsOn(provider: Provider | undefined, system: System): boolean {
    return (
        provider !== undefined &&
        provider.runs.os.includes(system.os === 'macos' ? 'macos' : 'linux') &&
        (provider.runs.family === undefined || system.families.includes(provider.runs.family))
    );
}

function listed(candidates: readonly Candidate[]): string {
    return candidates.map((one) => `${one.manager}: ${one.why}`).join('; ');
}

// value: the candidates of a resolution that fell so far, and why each did.
class Fell {
    readonly fell: Candidate[] = [];

    keep(left: readonly Method[], keeps: (one: Method) => boolean, why: string): readonly Method[] {
        return left.filter((one) => {
            if (keeps(one)) {
                return true;
            }
            this.fell.push({ manager: one.manager, why });
            return false;
        });
    }

    won(method: Method, why: string, bootstraps: boolean): Resolution {
        return { bootstraps, candidates: [{ manager: method.manager, why }, ...this.fell], method };
    }
}

// value: the ways left once the denied fell and a pin kept its manager alone; a pin left with none refuses, never
// falling back.
function allowed(item: { readonly name: string; readonly os: string }, fitting: readonly Method[], policy: Policy, fell: Fell): readonly Method[] {
    const { name, os } = item;
    const left = fell.keep(fitting, (one) => !policy.deny.includes(one.manager), 'denied');
    const { via } = policy;
    if (via === undefined) {
        return left;
    }
    const pinned = fell.keep(left, (one) => one.manager === via, `the file pins ${via}`);
    if (pinned.length === 0) {
        throw pinnedUnavailable.of(`${name} via ${via} on ${os}: ${listed(fell.fell) || `it names no way of ${via}`}`);
    }
    return pinned;
}

// invariant: the resolution of one item, pure (ADR-022, RECONCILED 3.3): the ways of its `from:` for the machine's
// system whose manager runs on it; the denied dropped; a `via` keeps its manager alone and never falls back; the
// manager the item was recorded with stays its manager while it is a candidate, so a second copy is never installed;
// a version asked drops the managers that cannot install one; then the order of `prefer`, the managers' rank and their
// key; the first whose manager the machine holds wins, the script always held; else the first whose manager the plan
// may install (the system's home manager, one `prefer` or `via` names, or one whose plugin a file of the plan names),
// which the plan then installs first; else a refusal that lists every candidate and why it fell.
export function resolve(name: string, app: App, facts: Facts, policy: Policy): Resolution {
    const { system } = facts;
    const fitting = entries(app).filter((one) => fits(one, system) && runsOn(providerOf(one.manager), system));
    if (fitting.length === 0) {
        throw noMethod.of(`${name} on ${system.os}`);
    }
    const fell = new Fell();
    let left = allowed({ name, os: system.os }, fitting, policy, fell);
    const recorded = left.find((one) => one.manager === facts.held);
    if (recorded !== undefined) {
        return fell.won(recorded, 'it installed the item', false);
    }
    const { version } = policy;
    if (version !== undefined) {
        const exact = (one: Method): boolean => providerOf(one.manager)?.can.versions === 'exact';
        left = fell.keep(left, exact, `it cannot install version ${version}`);
    }
    const ordered = left.toSorted(before(policy.prefer));
    const present = ordered.find((one) => one.manager === 'script' || system.ways.includes(one.manager));
    if (present !== undefined) {
        return fell.won(present, 'it is on the machine', false);
    }
    const named = new Set([...policy.prefer, ...facts.named, ...(policy.via === undefined ? [] : [policy.via])]);
    const brought = ordered.find((one) => providerOf(one.manager)?.home === system.os || named.has(one.manager));
    if (brought !== undefined) {
        return fell.won(brought, 'the plan installs it first', true);
    }
    const absent = 'it is not on the machine, and no file names it under `prefer:` or `via:`';
    fell.keep(ordered, () => false, absent);
    throw noManager.of(`${name} on ${system.os}: ${listed(fell.fell)}`);
}

// invariant: the managers a plugin brings once its app is installed, by the keys of `from:` they answer to.
export function managersOf(manifest: Manifest | undefined): readonly string[] {
    return manifest?.manager?.keys ?? [];
}

// invariant: what the chosen method requires besides the plugin's own `requires`: the plugin that brings its
// manager, when the machine does not already hold it. A manager the system gives (apt on Debian) or a script requires
// nothing; the plugins are the Library's, by name, and of several that bring the manager, the one `holder` picks
// brings it, as the setting brick picks the plugin of a setting.
export function brings(
    method: Method,
    system: System,
    library: ReadonlyMap<string, Manifest>,
): readonly string[] {
    const given = way(method);
    if (given === 'script' || system.ways.includes(given)) {
        return [];
    }
    const giving = holder(library, (manifest) => managersOf(manifest).includes(given));
    return giving === undefined ? [] : [giving];
}

// value: the keys of every manager this build compiles.
export const managerKeys: readonly string[] = [...providers.keys()];

// value: the shell a script runs by: a fetched one's own, else `sh` (plan amendment 203 (a)).
export function shellOf(method: Method): 'bash' | 'sh' {
    return (method.script?.run ?? '') === '' ? (method.script?.shell ?? 'sh') : 'sh';
}

// value: what the step of a script says: a fetched one names its address and the sum of the plugin that names it,
// both known before anything is fetched, so a plan and its install say it alike (plan amendment 150 (c)), and the
// shell it runs by when it is not `sh`, a word of what the owner consents to (plan amendment 203 (a)).
export function scriptedStep(name: string, method: Method, source: string): string {
    const url = method.script?.url ?? '';
    const shell = shellOf(method);
    const by = shell === 'sh' ? '' : ` and run by ${shell}`;
    return (method.script?.run ?? '') === '' && url !== ''
        ? `run the install script of ${name}, fetched from ${url} as the install runs${by}, of the plugin ${source}`
        : `run the install script of ${name}`;
}
