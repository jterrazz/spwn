import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Install } from '../../contract/documents.ts';
import { managerOf } from './exact.ts';
import type { Exact } from './exact.ts';
import type { Act } from './planning.ts';
import { alreadyThere } from './saying.ts';

type Has = ((name: string) => boolean) | undefined;

// invariant: a package that is there with no record of Spwn's is not said to be installed: the step sets its version. The
// plan of a file keeps the words of its preview, which is read with no machine to look at.
function setting(step: Step, { name, version, way }: Exact, plugin: string): Step {
    const does = `set ${name} to ${version} with ${managerOf(way)} for ${plugin}, already on the machine`;
    const said = writes(does, step.run(), ...step.files());
    return step.root() ? said.asRoot() : said;
}

// value: a step followed by why it is there, in the words of a plugin that says it.
function because(step: Step, why: string): Step {
    const does = `${step.does()}: ${why.replace(/\.$/u, '')}`;
    const [reason, unknown] = step.unknown();
    const said = unknown
        ? writesUnknown(does, step.run(), reason)
        : writes(does, step.run(), ...step.files());
    return step.root() ? said.asRoot() : said;
}

// value: what the inventory says of the package a step names: its words when it is already there (`already`), and
// whether it is new (`fresh`).
function standing(
    step: Step,
    exact: Exact,
    of: { readonly already: Has; readonly fresh: Has; readonly plugin: string },
): { readonly fresh?: boolean; readonly step?: Step } {
    return {
        ...(of.already?.(exact.name) === true ? { step: setting(step, exact, of.plugin) } : {}),
        ...(of.fresh ? { fresh: of.fresh(exact.name) } : {}),
    };
}

// value: the steps of a plugin with the address they fetch from, and the words of what is there, as the inventory says it.
export function worded(
    plugin: string,
    acts: readonly Act[],
    of: Pick<Act, 'changed' | 'from'> & {
        readonly already: Has;
        readonly fresh: Has;
        readonly why?: string | undefined;
    },
): readonly Act[] {
    const { already, fresh, why, ...marked } = of;
    return acts.map((act) => {
        const said = {
            ...act,
            ...marked,
            ...(act.exact ? standing(act.step, act.exact, { already, fresh, plugin }) : {}),
        };
        return why === undefined ? said : { ...said, step: because(said.step, why) };
    });
}

// value: a sentence for each version already there that the steps of a first install take into use.
export function takenUp(
    plugin: string,
    at: Install | undefined,
    acts: readonly Act[],
    loose: ((name: string, version: string) => boolean) | undefined,
): readonly string[] {
    return (at === undefined ? acts : []).flatMap(({ exact }) =>
        exact !== undefined && loose?.(exact.name, exact.version) === true
            ? [alreadyThere(plugin, exact)]
            : [],
    );
}
