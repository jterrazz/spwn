import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { climbsOnHost, noSuchPackage, stepFailed, storeSignedOut } from '../../contract/modes.ts';
import type { Asking } from '../../contract/provider.ts';
import { named } from '../domain/places.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import { isVersion } from '../domain/versioned.ts';
import { quoted } from '../domain/written.ts';
import { own, reading } from './archive.ts';
import type { Lists } from './archive.ts';

// value: the manager of a way, as its provider asks it whether it holds a name, and how a sentence names it and one
// of its packages; none for a way with no manager to ask.
type Asked = Asking & { readonly says: string; readonly one: string };

function managerFor(way: string): Asked | undefined {
    const provider = providerOf(way);
    const asking = provider?.exact;
    return provider === undefined || asking === undefined
        ? undefined
        : {
              asks: asking.asks,
              holds: asking.holds,
              one: provider.one,
              says: provider.says,
              climbs: asking.climbs,
              unheard: asking.unheard,
          };
}

// value: a refusal, on This Mac, of a package its manager says it installs by reaching root itself.
function unclimbed(
    machine: Machine,
    manager: Asked,
    asked: { readonly name: string; readonly output: string; readonly plugin: string },
): void {
    if (!machine.guest() && manager.climbs?.(asked.output) === true) {
        throw climbsOnHost.of(
            `${asked.plugin}: the ${manager.one} ${quoted(asked.name)} is shipped as an installer package, which ${manager.says} installs by reaching root itself, an admin command the plan neither names nor authorizes once: on This Mac it is refused until a way is proved, and it installs in a machine of the fleet`,
        );
    }
}

// invariant: a manager that installs only what an account owns (`account`), the App Store, is asked as the user
// whether an account is signed in before any name it confirmed is planned or carried: one that says it is signed out
// refuses the plan, `plugins.signed-out`, since Spwn signs into nothing; any other answer, or none, leaves the account
// unknown, and the step that fails for it says so (`signedOutStep`). A manager asked for no name is asked nothing.
async function signedIn(
    context: Context,
    machine: Machine,
    of: { readonly plugin: string; readonly way: string; readonly names: readonly string[] },
): Promise<void> {
    const account = providerOf(of.way)?.account;
    if (account === undefined || of.names.length === 0) {
        return;
    }
    const ran = await machine.run(context, ...inC(account.asks)).catch(() => undefined);
    if (ran !== undefined && account.out(ran.output)) {
        throw signedOutOf(machine, of);
    }
}

function signedOutOf(
    machine: Machine,
    of: { readonly plugin: string; readonly way: string },
): Error {
    return storeSignedOut.of(
        `${of.plugin}: no account is signed in to ${managerOf(of.way)} on ${machine.name()}, and it installs only an app that account already owns`,
    );
}

// invariant: a step that failed, of a manager that installs only what an account owns, whose answer says no account
// is signed in (`refused`), is `plugins.signed-out`, the same refusal as a plan's, with its words to sign in: the
// question a plan asks cannot answer on every system (macOS 12 and later for the App Store). Any other failure, and a
// step of any other manager, is none.
export function signedOutStep(
    machine: Machine,
    act: { readonly plugin: string; readonly exact?: Exact },
    output: string,
): Error | undefined {
    const way = act.exact?.way ?? '';
    return providerOf(way)?.account?.refused(output) === true
        ? signedOutOf(machine, { plugin: act.plugin, way })
        : undefined;
}

type Of = { readonly plugin: string; readonly way: string; readonly lists: Lists };

// invariant: a read that was cut on its way is said so, never taken for a name the manager does not hold.
async function answerOf(
    context: Context,
    machine: Machine,
    of: Of & { readonly manager: Asked },
    name: string,
): Promise<Ran | undefined> {
    if (!named(of.way, name)) {
        return undefined;
    }
    const options = of.way === 'apt' ? await of.lists.options(context, of.plugin) : [];
    const ran = await machine
        .run(context, ...inC(of.manager.asks(name, options)))
        .catch(() => undefined);
    const cut = ran === undefined ? undefined : of.manager.unheard?.(name, ran.exit);
    if (cut !== undefined) {
        throw stepFailed.of(`${of.plugin}: ${cut}`);
    }
    return ran;
}

// invariant: before any step asks a manager for a name, the manager says, asked as the user, that it holds exactly
// one package of that very name, and at which version: the plan then names the package it installs. A name the
// manager would read otherwise (a pattern, another package, a removal), one it does not hold, one it answers with
// no version or a version no manager prints, or a name that is none for its way refuses the plan, before any record
// is written and any step runs, and so does, on This Mac, a package its manager says it would install by reaching root
// itself (`climbs`), a cask shipped as an installer package (RECONCILED U13). A way with no manager confirms nothing. apt is asked from the lists given: a plan's
// archive, or the machine's own at the carry.
export async function exactly(
    context: Context,
    machine: Machine,
    of: Of,
    names: readonly string[],
): Promise<ReadonlyMap<string, string>> {
    const confirmed = new Map<string, string>();
    const manager = managerFor(of.way);
    if (manager === undefined) {
        return confirmed;
    }
    for (const name of new Set(names)) {
        const ran = await answerOf(context, machine, { ...of, manager }, name);
        const at = ran?.exit === 0 ? manager.holds(name, ran.output) : '';
        if (!isVersion(of.way, at)) {
            throw noSuchPackage.of(
                `${of.plugin}: ${manager.says} holds no ${manager.one} named exactly ${quoted(name)}`,
            );
        }
        unclimbed(machine, manager, { name, output: ran?.output ?? '', plugin: of.plugin });
        confirmed.set(name, at);
    }
    await signedIn(context, machine, { names: [...confirmed.keys()], ...of });
    return confirmed;
}

// invariant: the version a manager holds each of several names at now is read as the user in one read of them all
// (`newest`, RECONCILED 3.4: one batched read per manager), from the lists given, never refreshed; a read that fails,
// as one of a name the manager no longer holds fails whole, or a manager with no such read, is asked name by name as a
// plan asks it (`exactly`). A name it answers no version a manager prints of, or none, is left out: it says nothing.
export async function newest(
    context: Context,
    machine: Machine,
    of: { readonly plugin: string; readonly way: string; readonly lists: Lists },
    names: readonly string[],
): Promise<ReadonlyMap<string, string>> {
    const asking = [...new Set(names)].filter((name) => named(of.way, name));
    const batch = providerOf(of.way)?.newest;
    if (batch !== undefined && asking.length > 0) {
        const options = of.way === 'apt' ? await of.lists.options(context, of.plugin) : [];
        const ran = await machine
            .run(context, ...inC(batch.asks(asking, options)))
            .catch(() => undefined);
        if (ran?.exit === 0) {
            return new Map(
                [...batch.holds(asking, ran.output)].filter(([, at]) => isVersion(of.way, at)),
            );
        }
    }
    const each = new Map<string, string>();
    for (const name of asking) {
        const at = await exactly(context, machine, of, [name]).then(
            (answered) => answered.get(name),
            () => undefined,
        );
        if (at !== undefined) {
            each.set(name, at);
        }
    }
    return each;
}

// value: what a manager holds each name at now, read as a plan reads it: apt from an archive of its own (`reading`).
export async function afresh(
    context: Context,
    machine: Machine,
    of: { readonly plugin: string; readonly way: string },
    names: readonly string[],
): Promise<ReadonlyMap<string, string>> {
    return await reading(
        context,
        machine,
        async (lists) => await exactly(context, machine, { ...of, lists }, names),
    );
}

// value: a name a step asks its manager for, the way it asks it by, and the version the plan named it at.
export type Exact = { readonly name: string; readonly version: string; readonly way: string };

// value: a name a step asks a manager that an earlier step of the same plan installs: the way it asks it by, and the
// step that asks it at the version the manager answers once it is installed.
export type Later = {
    readonly name: string;
    readonly way: string;
    readonly build: (version: string) => Step;
};

// value: how a sentence of a plan names the manager of a way.
export function managerOf(way: string): string {
    return providerOf(way)?.says ?? way;
}

// invariant: a step whose manager an earlier step of the same plan installed asks that manager, as the user, just
// before it runs and after that install, whether it holds exactly one package of its name, by the same question and
// with the same refusal as a plan's (`exactly`): refused, the step does not run, nor any after it. Held, the step runs
// at the version the manager answered, and that is what it says it ran (plan amendment 199, EXACT-LATER). Every other
// step is left as the plan named it.
export async function checked<Each extends { readonly plugin: string; readonly step: Step }>(
    context: Context,
    machine: Machine,
    act: Each & { readonly later?: Later },
): Promise<Each & { readonly exact?: Exact }> {
    const { later } = act;
    if (later === undefined) {
        return act;
    }
    const answered = await exactly(
        context,
        machine,
        { lists: own, plugin: act.plugin, way: later.way },
        [later.name],
    );
    const at = answered.get(later.name) ?? '';
    return {
        ...act,
        exact: { name: later.name, version: at, way: later.way },
        step: later.build(at),
    };
}

// value: the acts of a plugin's steps, one per name its manager is asked, in order, each keeping that name and the
// version the plan named it at, which the manager is asked again for before the step runs.
export function acted(
    plugin: string,
    steps: readonly Step[],
    given: {
        readonly names: readonly string[];
        readonly held: ReadonlyMap<string, string>;
        readonly way: string;
        readonly fetched: boolean;
    },
): readonly {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
}[] {
    return steps.map((step, index) => {
        const name = given.names[index];
        const at = name === undefined ? undefined : given.held.get(name);
        return {
            fetched: given.fetched,
            plugin,
            step,
            ...(name === undefined || at === undefined
                ? {}
                : { exact: { name, version: at, way: given.way } }),
        };
    });
}

// invariant: a plan shown is carried out only while each manager still holds every name its steps ask at the version
// the plan named: each is asked again, as the user, before the first step of the carry runs, so a list refreshed
// between the plan and the owner's word never turns a root step into another package. A name held at another
// version, as another package or as none refuses the carry before any record is written and any step runs.
export async function still(
    context: Context,
    machine: Machine,
    acts: readonly { readonly plugin: string; readonly exact?: Exact }[],
): Promise<void> {
    for (const act of acts) {
        const shown = act.exact;
        if (shown !== undefined) {
            const asked = await exactly(
                context,
                machine,
                { lists: own, plugin: act.plugin, way: shown.way },
                [shown.name],
            );
            const now = asked.get(shown.name) ?? '';
            if (now !== shown.version) {
                const says = providerOf(shown.way)?.says ?? shown.way;
                throw noSuchPackage.of(
                    `${act.plugin}: ${says} holds ${quoted(shown.name)} at ${now}, not at the ${shown.version} the plan showed`,
                );
            }
        }
    }
}
