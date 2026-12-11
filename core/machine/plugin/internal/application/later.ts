import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Method } from '../../../../plugin/manifest.ts';
import { marked } from '../domain/marked.ts';
import { way } from '../domain/method.ts';
import { installs as installing, later, managed } from '../domain/steps.ts';
import type { Lists } from './archive.ts';
import { acted, exactly, managerOf } from './exact.ts';
import type { Exact, Later } from './exact.ts';

// value: the names of the global packages Bun holds, as `bun pm ls -g` prints them, asked as the user through the
// guest's fixed folders, Bun's own among them: each line after the branch of its tree read as `name@version`, a scoped
// `@scope/name` whole; none when Bun cannot answer (plan amendment 204 (c)).
async function bunGlobals(context: Context, machine: Machine): Promise<readonly string[]> {
    const listed = await machine.run(context, 'bun', 'pm', 'ls', '-g').catch(() => undefined);
    const lines = listed?.exit === 0 ? listed.output.split('\n') : [];
    return lines.flatMap((line) => {
        const entry = /^[└├]── (?<entry>\S+)$/u.exec(line.trim())?.groups?.entry ?? '';
        const at = entry.lastIndexOf('@');
        return at > 0 ? [entry.slice(0, at)] : [];
    });
}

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
function deferred(
    one: Apped,
    by: string,
    asking: readonly string[],
    changed: string | undefined,
): readonly Acted[] {
    return later(one.name, one.app, one.method, managerOf(by)).map((shown, index) => {
        const step = marked(shown, changed);
        const name = asking[index] ?? '';
        const build = (version: string): Step => {
            const built = installing(one.name, one.app, one.method, {
                body: '',
                held: new Map(asking.map((each) => [each, version])),
                source: one.source,
            })[index];
            return built === undefined ? step : marked(built, changed);
        };
        return { fetched: false, later: { build, name, way: by }, plugin: one.name, step };
    });
}

// invariant: a plugin's acts each name their package at the version its manager answers at plan time, unless that
// manager is one an earlier plugin of the same plan installs (`brought`), which may not be on the machine yet: those
// are named as checked once it is installed, and ask it at the carry (plan amendment 199, EXACT-LATER). apt is always
// on a machine, so its names are always asked at plan time, whatever a plugin says it installs. A plugin by Bun, which
// keeps no record, has no act once Bun's global packages hold each name it asks (plan amendment 204 (c)), so a machine
// that installed it matches what wants it. A plugin a Machinefile's key plans again since its file changed has every
// step marked with its sum now (`changed`).
export async function actsOf(
    context: Context,
    machine: Machine,
    one: Apped,
    against: {
        readonly lists: Lists;
        readonly brought: ReadonlySet<string>;
        readonly body: string;
        readonly changed?: string;
    },
): Promise<readonly Acted[]> {
    const by = way(one.method);
    const asking = managed(one.method);
    const { changed } = against;
    if (by !== 'apt' && asking.length > 0 && against.brought.has(by)) {
        return deferred(one, by, asking, changed);
    }
    if (by === 'bun' && asking.length > 0) {
        const globals = await bunGlobals(context, machine);
        if (asking.every((name) => globals.includes(name))) {
            return [];
        }
    }
    const held = await exactly(context, machine, { ...against, plugin: one.name, way: by }, asking);
    const { body } = against;
    const steps = installing(one.name, one.app, one.method, { body, held, source: one.source });
    const acts = acted(
        one.name,
        steps.map((step) => marked(step, changed)),
        {
            fetched: body !== '',
            held,
            names: asking,
            way: by,
        },
    );
    return acts;
}
