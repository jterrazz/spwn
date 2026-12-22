import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { managerOf } from './exact.ts';
import type { Exact } from './exact.ts';

type Has = ((name: string) => boolean) | undefined;

// invariant: a package that is there with no record of Spwn's is not said to be installed: the step sets its version. The
// plan of a file keeps the words of its preview, which is read with no machine to look at.
function setting(step: Step, { name, version, way }: Exact, plugin: string): Step {
    const does = `set ${name} to ${version} with ${managerOf(way)} for ${plugin}, already on the machine`;
    const said = writes(does, step.run(), ...step.files());
    return step.root() ? said.asRoot() : said;
}

// value: what the inventory says of the package a step names: its words when it is already there (`already`), and
// whether it is new (`fresh`).
export function standing(
    step: Step,
    exact: Exact,
    of: { readonly already: Has; readonly fresh: Has; readonly plugin: string },
): { readonly fresh?: boolean; readonly step?: Step } {
    return {
        ...(of.already?.(exact.name) === true ? { step: setting(step, exact, of.plugin) } : {}),
        ...(of.fresh ? { fresh: of.fresh(exact.name) } : {}),
    };
}
