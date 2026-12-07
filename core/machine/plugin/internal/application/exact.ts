import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { noSuchPackage } from '../../contract/modes.ts';
import { named, quoted } from '../domain/places.ts';
import { own, reading } from './archive.ts';
import type { Lists } from './archive.ts';

// value: a version as a manager prints one: letters, digits and `.+~:_-`, which a sentence of a plan may hold.
const version = /^[\w.+~:-]+$/u;

function fields(output: string, field: string): readonly string[] {
    const head = `${field}: `;
    return output
        .split('\n')
        .filter((line) => line.startsWith(head))
        .map((line) => line.slice(head.length).trim());
}

function held(value: unknown): object | undefined {
    return typeof value === 'object' && value !== null ? value : undefined;
}

// value: the one object of JSON a manager printed, read past what it warned of before and after; none when it
// printed none.
function printed(output: string): object | undefined {
    const [from, to] = [output.indexOf('{'), output.lastIndexOf('}')];
    if (from === -1 || to < from) {
        return undefined;
    }
    try {
        const parsed: unknown = JSON.parse(output.slice(from, to + 1));
        return held(parsed);
    } catch {
        return undefined;
    }
}

function text(of: object | undefined, key: string): string {
    const value: unknown = of === undefined ? undefined : Reflect.get(of, key);
    return typeof value === 'string' ? value : '';
}

// value: the version apt holds a name at, when every package `apt-cache show` answers is named that very name: a
// pattern, apt's mark of an install, an architecture or a release answer one named otherwise, a virtual one none.
function aptHolds(name: string, output: string): string {
    const packages = fields(output, 'Package');
    return packages.every((one) => one === name) ? (fields(output, 'Version')[0] ?? '') : '';
}

// value: the version Homebrew holds a cask at, when it answers exactly one cask whose full token is that very name:
// a cask renamed answers its new token, and one of another tap the full token `owner/tap/cask`.
function brewHolds(name: string, output: string): string {
    const casks: unknown = Reflect.get(printed(output) ?? {}, 'casks');
    const listed: readonly unknown[] = Array.isArray(casks) ? casks : [];
    const one = listed.length === 1 ? held(listed[0]) : undefined;
    return text(one, 'full_token') === name ? text(one, 'version') : '';
}

// value: the stable version Homebrew holds a formula at, when it answers exactly one formula whose full name is that
// very name: an alias answers the formula it stands for, an old name the new one, and one of another tap the full name
// `owner/tap/formula`.
function formulaHolds(name: string, output: string): string {
    const formulae: unknown = Reflect.get(printed(output) ?? {}, 'formulae');
    const listed: readonly unknown[] = Array.isArray(formulae) ? formulae : [];
    const one = listed.length === 1 ? held(listed[0]) : undefined;
    const versions = one === undefined ? undefined : held(Reflect.get(one, 'versions'));
    return text(one, 'full_name') === name ? text(versions, 'stable') : '';
}

// value: the version Bun's registry holds a package at, when the package it answers is named that very name.
function bunHolds(name: string, output: string): string {
    const one = printed(output);
    return text(one, 'name') === name ? text(one, 'version') : '';
}

// value: a manager a step may ask for a name: how a sentence names it and one of its packages, what it is asked, as
// the user, to learn whether it holds a name, given the options that say which lists it reads, and how its answer is
// read: the version it holds that very name at, or none.
type Manager = {
    readonly says: string;
    readonly one: string;
    readonly asks: (name: string, options: readonly string[]) => readonly string[];
    readonly holds: (name: string, output: string) => string;
};

const managers = new Map<string, Manager>([
    [
        'apt',
        {
            asks: (name, options) => ['apt-cache', ...options, 'show', '--no-all-versions', name],
            holds: aptHolds,
            one: 'package',
            says: 'apt',
        },
    ],
    [
        'cask',
        {
            asks: (name) => ['brew', 'info', '--cask', '--json=v2', name],
            holds: brewHolds,
            one: 'cask',
            says: 'Homebrew',
        },
    ],
    [
        'formula',
        {
            asks: (name) => ['brew', 'info', '--formula', '--json=v2', name],
            holds: formulaHolds,
            one: 'formula',
            says: 'Homebrew',
        },
    ],
    [
        'bun',
        {
            asks: (name) => ['bun', 'pm', 'view', name, '--json'],
            holds: bunHolds,
            one: 'package',
            says: 'Bun',
        },
    ],
]);

// invariant: before any step asks a manager for a name, the manager says, asked as the user, that it holds exactly
// one package of that very name, and at which version: the plan then names the package it installs. A name the
// manager would read otherwise (a pattern, another package, a removal), one it does not hold, one it answers with
// no version or a version no manager prints, or a name that is none for its way refuses the plan, before any record
// is written and any step runs. A way with no manager confirms nothing. apt is asked from the lists given: a plan's
// archive, or the machine's own at the carry.
export async function exactly(
    context: Context,
    machine: Machine,
    of: { readonly plugin: string; readonly way: string; readonly lists: Lists },
    names: readonly string[],
): Promise<ReadonlyMap<string, string>> {
    const confirmed = new Map<string, string>();
    const manager = managers.get(of.way);
    if (manager === undefined) {
        return confirmed;
    }
    for (const name of new Set(names)) {
        const options =
            of.way === 'apt' && named(of.way, name)
                ? await of.lists.options(context, of.plugin)
                : [];
        const ran = named(of.way, name)
            ? await machine.run(context, ...manager.asks(name, options)).catch(() => undefined)
            : undefined;
        const at = ran?.exit === 0 ? manager.holds(name, ran.output) : '';
        if (!version.test(at)) {
            throw noSuchPackage.of(
                `${of.plugin}: ${manager.says} holds no ${manager.one} named exactly ${quoted(name)}`,
            );
        }
        confirmed.set(name, at);
    }
    return confirmed;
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
    return managers.get(way)?.says ?? way;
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
                const says = managers.get(shown.way)?.says ?? shown.way;
                throw noSuchPackage.of(
                    `${act.plugin}: ${says} holds ${quoted(shown.name)} at ${now}, not at the ${shown.version} the plan showed`,
                );
            }
        }
    }
}
