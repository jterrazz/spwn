import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App } from '../../../../plugin/manifest.ts';
import { noProgram, noUser } from '../../contract/modes.ts';
import type { Globals, Pinned } from '../../contract/provider.ts';
import type { Body } from '../domain/handed.ts';
import { marked } from '../domain/marked.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { accountName } from '../domain/providers/pkg.ts';
import { holdsName, providerOf } from '../domain/providers/registry.ts';
import { installs as installing, later, managed } from '../domain/steps.ts';
import type { Lists } from './archive.ts';
import { acted, exactly, managerOf } from './exact.ts';
import type { Exact, Later } from './exact.ts';
import { listing } from './listed.ts';

// value: what a plan says of a name the owner's own file of its manager pins, which wins over a pin of Spwn's.
function noticeOf(plugin: string, name: string, his: Pinned): string {
    const spwns = name === his.name ? `Spwn's install of ${name}` : `Spwn's pin ${name}`;
    return `${plugin}: ${his.file} pins ${his.name} at ${his.version}: his file wins; ${spwns} has no effect, so nothing is installed for it`;
}

// value: what a manager that keeps no record answers of the names asked of it, read once as the user: whether it holds
// each, in its globals at what the name asks (`holdsName`) or by a pin of the owner's own file, and that pin by name.
export async function globallyKept(
    context: Context,
    machine: Machine,
    globals: Globals,
    asking: readonly string[],
): Promise<{ readonly holds: boolean; readonly his: (name: string) => Pinned | undefined }> {
    const answered = await listing(context, machine, ...globals.asks);
    const listed = globals.names(answered);
    const pinned = globals.theirs?.(answered) ?? [];
    const normal = globals.normal ?? ((name: string): string => name);
    const his = (name: string): Pinned | undefined =>
        pinned.find((each) => normal(each.name) === normal(name));
    return {
        his,
        holds: asking.every((name) => his(name) !== undefined || holdsName(globals, listed, name)),
    };
}

// value: what a plan says of the names the owner's own file of their manager pins, whose pin wins over Spwn's.
export async function outranked(
    context: Context,
    machine: Machine,
    one: { readonly name: string; readonly method: Method },
): Promise<readonly string[]> {
    const globals = providerOf(way(one.method))?.globals;
    const asking = managed(one.method);
    if (globals?.theirs === undefined || asking.length === 0) {
        return [];
    }
    const { his } = await globallyKept(context, machine, globals, asking);
    return asking.flatMap((name) => {
        const pin = his(name);
        return pin === undefined ? [] : [noticeOf(one.name, name, pin)];
    });
}

// invariant: the account an installer package that installs for one account is handed is the one the plan runs as,
// read of the machine as that user while the plan is read (`/usr/bin/id -un`), so the plan shows it and the step
// carries it: never the account at the screen, which a plan over ssh, or a Mac where another account is logged in, does
// not run as. A machine that names no account plans nothing.
export async function accountOf(
    context: Context,
    machine: Machine,
    method: Method,
): Promise<string | undefined> {
    if (way(method) !== 'pkg' || method.pkg?.homebrew !== true) {
        return undefined;
    }
    const ran = await machine.run(context, '/usr/bin/id', '-un').catch(() => undefined);
    const user = ran?.exit === 0 ? ran.output.trim() : '';
    if (!accountName.test(user)) {
        throw noUser.of(user);
    }
    return user;
}

// value: an absolute path a plan may name and a shell hands as one word: `/`, then letters, digits and `._+/-` alone.
const absolute = /^\/[\w.+/-]+$/u;

// invariant: the program an admin step of a manager runs as root (`found`, mas) is the one root finds, read as the
// user while the plan is read, in the folders root looks in, so the plan and its digest name that very program by its
// absolute path, and root runs it and never looks for it. A manager whose admin steps name no program plans nothing
// here; one whose program is not found as an absolute path refuses the plan.
export async function programOf(
    context: Context,
    machine: Machine,
    method: Method,
): Promise<string | undefined> {
    const provider = providerOf(way(method));
    if (provider?.found === undefined) {
        return undefined;
    }
    const ran = await machine.run(context, ...provider.found).catch(() => undefined);
    const path = ran?.exit === 0 ? ran.output.trim() : '';
    if (!absolute.test(path)) {
        throw noProgram.of(provider.says);
    }
    return path;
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

// value: the acts of a plugin's install, and what the plan says of it with no step: a name the owner's own file of its
// manager pins, which wins over Spwn's.
type Acts = { readonly acts: readonly Acted[]; readonly notices: readonly string[] };

// invariant: a plugin's acts each name their package at the version its manager answers at plan time, unless that
// manager is one an earlier plugin of the same plan installs (`brought`), which may not be on the machine yet: those
// are named as checked once it is installed, and ask it at the carry (plan amendment 199, EXACT-LATER). apt is always
// on a machine, so its names are always asked at plan time, whatever a plugin says it installs. A plugin by a manager
// that keeps no record, Bun or uv, has no act once the manager's globals hold each name it asks, compared as the
// manager compares names, at the version a pin admits for a manager that lists versions (`holdsName`, plan amendment
// 204 (c)), so a machine that installed it matches what wants it, and a pin moved to another version installs it.
// A name another file of that manager pins, the owner's own file of mise, plans no act either, since his pin wins over
// any Spwn would write: the plan says so instead, every time it is read, and never plans that step again.
// A plugin a Machinefile's key plans again since its file changed has every step marked with its sum now (`changed`).
export async function actsOf(
    context: Context,
    machine: Machine,
    one: Apped,
    against: {
        readonly lists: Lists;
        readonly brought: ReadonlySet<string>;
        readonly body: Body;
        readonly changed?: string;
    },
): Promise<Acts> {
    const by = way(one.method);
    const asking = managed(one.method);
    const { changed } = against;
    if (by !== 'apt' && asking.length > 0 && against.brought.has(by)) {
        return { acts: deferred(one, by, asking, changed), notices: [] };
    }
    const globals = providerOf(by)?.globals;
    if (globals !== undefined && asking.length > 0) {
        const { holds } = await globallyKept(context, machine, globals, asking);
        if (holds) {
            return { acts: [], notices: await outranked(context, machine, one) };
        }
    }
    const held = await exactly(context, machine, { ...against, plugin: one.name, way: by }, asking);
    const { body } = against;
    const user = await accountOf(context, machine, one.method);
    const program = await programOf(context, machine, one.method);
    const steps = installing(one.name, one.app, one.method, {
        body,
        held,
        program,
        source: one.source,
        user,
    });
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
    return { acts, notices: [] };
}
