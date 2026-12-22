import type { App } from '../../../../plugin/manifest.ts';
import { noManager, noMethod, pinnedUnavailable, versionAlias } from '../../contract/modes.ts';
import type { Provider } from '../../contract/provider.ts';
import { always, entries, fits } from './method.ts';
import type { Method, System } from './method.ts';
import { providerOf } from './providers/registry.ts';
import { aliased } from './tools.ts';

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
// because a file of it names their plugin, the manager the item was recorded with, if any, and those that are there and
// fail when asked.
export type Facts = {
    readonly system: System;
    readonly named: readonly string[];
    readonly held?: string | undefined;
    readonly failing?: ReadonlySet<string> | undefined;
    readonly bringers?: Bringers | undefined;
};

// value: the plugin of the Library that brings a manager, empty when none does, and none when it cannot be told.
export type Bringers = (manager: string) => string | undefined;

// value: one candidate of a resolution and why it won or fell, as `explain` and a refusal say it.
export type Candidate = { readonly manager: string; readonly why: string };

// value: what a resolution answers: the way chosen, whether its manager is installed by the same plan, every candidate
// with its reason, and, for an item kept by the manager that installed it where the policy now picks another, the
// manager the policy picks, or none when it picks none (`moves`), and, when the policy forbids the manager it is kept
// by, a `deny` of it or a `via` to another, what forbids it (`forbidden`).
export type Resolution = {
    readonly method: Method;
    readonly bootstraps: boolean;
    readonly candidates: readonly Candidate[];
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};
// invariant: a word of a policy names a manager whole, every key it answers to, as `--manager` does (R3): `brew`
// covers casks and formulae, `cask` the casks alone.
export function coverer(words: readonly string[], key: string): string | undefined {
    const answers = providerOf(key)?.answers;
    return words.find((word) => word === key || word === answers);
}

export function covers(words: readonly string[], key: string): boolean {
    return coverer(words, key) !== undefined;
}

// value: whether a way's manager installs the very version it is asked for.
function exact(one: Method): boolean {
    return providerOf(one.manager)?.can.versions === 'exact';
}

// value: where a way stands: `managers.prefer`'s order, a manager of exact versions last where nothing pins, rank, key.
function rankOf(
    key: string,
    prefer: readonly string[],
    pinned: boolean,
): readonly [number, number, number, string] {
    const at = prefer.findIndex((word) => covers([word], key));
    const unasked = !pinned && providerOf(key)?.can.versions === 'exact' ? 1 : 0;
    return [at === -1 ? prefer.length : at, unasked, providerOf(key)?.rank ?? 100, key];
}

// invariant: a manager of exact versions, mise, is the way of an item a file pins a version or a manager to; asked
// for neither, it brings no version of its own, so it ranks after every other way the item names, a script
// included, unless `managers.prefer` orders it: Bun is installed by its maker's script, and by mise only where a file
// pins it there.
function before(policy: Policy): (a: Method, b: Method) => number {
    const pinned = policy.version !== undefined || policy.via !== undefined;
    return (a, b) => {
        const [one, other] = [
            rankOf(a.manager, policy.prefer, pinned),
            rankOf(b.manager, policy.prefer, pinned),
        ];
        return (
            one[0] - other[0] ||
            one[1] - other[1] ||
            one[2] - other[2] ||
            (one[3] < other[3] ? -1 : one[3] > other[3] ? 1 : 0)
        );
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
function allowed(
    item: { readonly name: string; readonly os: string },
    fitting: readonly Method[],
    policy: Policy,
    fell: Fell,
): readonly Method[] {
    const { name, os } = item;
    const left = fell.keep(fitting, (one) => !covers(policy.deny, one.manager), 'denied');
    const { via } = policy;
    if (via === undefined) {
        return left;
    }
    const pinned = fell.keep(left, (one) => covers([via], one.manager), `the file pins ${via}`);
    if (pinned.length === 0) {
        throw pinnedUnavailable.of(
            `${name} via ${via} on ${os}: ${listed(fell.fell) || `it names no way of ${via}`}`,
        );
    }
    return pinned;
}

// value: why a manager the machine lacks and no plugin brings cannot install anything.
export const unbrought = 'it is not on the machine, and no plugin of the Library brings it';

// value: why a manager the machine lacks cannot install an item, with the plugin to add when the Library has one.
function absent(manager: string, bringers: Bringers | undefined): string {
    const by = bringers?.(manager);
    if (by === undefined) {
        return 'it is not on the machine, and no file names it under `managers.prefer` or `via:`';
    }
    return by === ''
        ? unbrought
        : `it is not on the machine: add \`${by}\` to \`plugins:\`, or name ${manager} under \`managers.prefer\``;
}

function chosen(
    name: string,
    fitting: readonly Method[],
    facts: Facts,
    policy: Policy,
): Resolution {
    const { system } = facts;
    const fell = new Fell();
    let left = allowed({ name, os: system.os }, fitting, policy, fell);
    const { version } = policy;
    if (version !== undefined) {
        left = fell.keep(left, exact, `it cannot install version ${version}`);
        if (left.length > 0 && aliased(version)) {
            throw versionAlias.of(
                `${name}: the file pins version ${JSON.stringify(version)}, which is no version but an alias: ${left.map((one) => one.manager).join(', ')} installs the exact version it is asked, so a pin to it starts with a digit, never \`lts\`, \`latest\` or another name it resolves as it chooses`,
            );
        }
    }
    const ordered = left.toSorted(before(policy));
    const present = ordered.find((one) => always(one.manager) || system.ways.includes(one.manager));
    if (present !== undefined) {
        return fell.won(present, 'it is on the machine', false);
    }
    const named = new Set([
        ...policy.prefer,
        ...facts.named,
        ...(policy.via === undefined ? [] : [policy.via]),
    ]);
    const brought = ordered.find(
        (one) => providerOf(one.manager)?.home === system.os || covers([...named], one.manager),
    );
    if (brought !== undefined) {
        return fell.won(brought, 'the plan installs it first', true);
    }
    const fails = (one: Method): boolean => facts.failing?.has(one.manager) === true;
    const missing = fell.keep(ordered, (one) => !fails(one), 'it did not answer');
    for (const one of missing) {
        fell.keep([one], () => false, absent(one.manager, facts.bringers));
    }
    throw noManager.of(`${name} on ${system.os}: ${listed(fell.fell)}`);
}

// value: the resolution of one item (`resolved`), a version a file pins it to asked with each name (`versioned`).
export function resolve(name: string, app: App, facts: Facts, policy: Policy): Resolution {
    return versioned(resolved(name, app, facts, policy), policy.version);
}

// invariant: a version a file pins an item to is asked of the manager chosen, which installs the very version it is
// asked (`versions: 'exact'`), with each name: `node@22`, which that manager resolves to one exact version before the
// plan is shown, and the step installs that one. A manager that installs no version asked is never chosen for a pin
// with a version, so a version is never dropped on the way.
function versioned(resolution: Resolution, version: string | undefined): Resolution {
    const { method } = resolution;
    return version === undefined || !exact(method)
        ? resolution
        : {
              ...resolution,
              method: { ...method, names: method.names.map((one) => `${one}@${version}`) },
          };
}

// invariant: the resolution of one item, pure (ADR-022, RECONCILED 3.3): the ways of its `install:` for the machine's
// system whose manager runs on it. The manager the item is held by (its record, the globals of a manager that keeps
// none, or the list of the system's manager that holds it installed by hand) stays its manager while it is one of those
// ways, whatever the policy says now, so a second copy is never installed: where the policy, its `prefer`, a `deny` or
// a `via`, now picks another manager or none, the item is kept and the resolution names the manager the policy picks
// (`moves`), which it moves to only once the owner removes it and applies again; where the policy forbids the manager
// it is kept by, a `deny` of it or a `via` to another, the resolution says so (`forbidden`), and a plan that would run
// a step of it is refused rather than run the forbidden manager or a second one (`planning.ts`). Otherwise the denied
// are dropped; a `via` keeps its manager alone and never falls back; a version asked drops the managers that cannot
// install one, and an alias asked of the ones left (`lts`) refuses; then the order of `prefer`, a manager of exact
// versions after the others where nothing pins the item, the managers' rank and their key; the first whose manager the machine holds
// wins, the script always held, so a manager present beats a preferred absent one; else the first whose manager the
// plan may install (the system's home manager, one `prefer` or `via` names, or one whose plugin a file of the plan
// names), which the plan then installs first; else a refusal that lists every candidate and why it fell.
function resolved(name: string, app: App, facts: Facts, policy: Policy): Resolution {
    const { system } = facts;
    const fitting = entries(app).filter(
        (one) => fits(one, system) && runsOn(providerOf(one.manager), system),
    );
    if (fitting.length === 0) {
        throw noMethod.of(`${name} on ${system.os}`);
    }
    const kept = fitting.find((one) => one.manager === facts.held);
    if (kept === undefined) {
        return chosen(name, fitting, facts, policy);
    }
    let picks: string;
    try {
        picks = chosen(name, fitting, { ...facts, held: undefined }, policy).method.manager;
    } catch {
        picks = '';
    }
    if (picks === kept.manager) {
        return {
            bootstraps: false,
            candidates: [{ manager: kept.manager, why: 'it installed the item' }],
            method: kept,
        };
    }
    const now = picks === '' ? 'the policy now picks none' : `the policy now picks ${picks}`;
    const { via } = policy;
    const denied = coverer(policy.deny, kept.manager);
    const forbidden =
        denied === undefined
            ? via !== undefined && !covers([via], kept.manager)
                ? `the file pins ${via}`
                : undefined
            : `the file denies ${denied}`;
    return {
        bootstraps: false,
        candidates: [
            {
                manager: kept.manager,
                why: `it installed the item; ${now}, and it moves only once removed`,
            },
        ],
        method: kept,
        moves: picks,
        ...(forbidden === undefined ? {} : { forbidden }),
    };
}
