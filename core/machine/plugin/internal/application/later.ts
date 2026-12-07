import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Method } from '../../../../plugin/manifest.ts';
import { way } from '../domain/method.ts';
import { installs as installing, later, managed } from '../domain/steps.ts';
import type { Lists } from './archive.ts';
import { acted, exactly, managerOf } from './exact.ts';
import type { Exact, Later } from './exact.ts';
import { heldOf } from './reading.ts';

// value: a plugin of a plan with an app: its name, its app, the method chosen for the machine, and the digest of what
// the Library gave of it.
type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly source: string;
};

// value: one act of a plugin's install: its step, as the plan shows it, and the name it asks a manager for, at the
// version the manager answered at plan time, or to be asked once that manager is installed.
type Acted = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
    readonly later?: Later;
};

// value: the acts of a plugin whose manager an earlier step of the same plan installs: each step as the plan shows it,
// and the step its install runs once that manager answered the version it holds the name at.
function deferred(one: Apped, by: string, asking: readonly string[]): readonly Acted[] {
    return later(one.name, one.app, one.method, managerOf(by)).map((step, index) => {
        const name = asking[index] ?? '';
        const build = (version: string): Step =>
            installing(one.name, one.app, one.method, {
                body: '',
                held: new Map(asking.map((each) => [each, version])),
                source: one.source,
            })[index] ?? step;
        return { fetched: false, later: { build, name, way: by }, plugin: one.name, step };
    });
}

// invariant: a plugin's acts each name their package at the version its manager answers at plan time, unless that
// manager is one an earlier plugin of the same plan installs (`brought`), which may not be on the machine yet: those
// are named as checked once it is installed, and ask it at the carry (plan amendment 199, EXACT-LATER). apt is always
// on a machine, so its names are always asked at plan time. The flag says the acts are deferred.
export async function actsOf(
    context: Context,
    machine: Machine,
    one: Apped,
    against: {
        readonly lists: Lists;
        readonly brought: ReadonlySet<string>;
        readonly body: string;
    },
): Promise<readonly [readonly Acted[], boolean]> {
    const by = way(one.method);
    const asking = managed(one.method);
    if (by !== 'apt' && asking.length > 0 && against.brought.has(by)) {
        return [deferred(one, by, asking), true];
    }
    const held = await exactly(context, machine, { ...against, plugin: one.name, way: by }, asking);
    const { body } = against;
    const confirmed = { body, held, source: one.source };
    const acts = acted(one.name, installing(one.name, one.app, one.method, confirmed), {
        fetched: body !== '',
        held,
        names: asking,
        way: by,
    });
    return [acts, false];
}

// value: which names the machine holds now, as their manager confirms it; a manager the plan itself installs that
// cannot answer yet holds none of them.
export async function holding(
    context: Context,
    machine: Machine,
    by: string,
    given: { readonly asking: readonly string[]; readonly later: boolean },
): Promise<(name: string) => boolean> {
    const answer = heldOf(context, machine, by, given.asking);
    return given.later ? await answer.catch(() => () => false) : await answer;
}
