import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Moved } from '../../contract/provider.ts';
import { brewed } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import type { Lists } from './archive.ts';
import { managerOf } from './exact.ts';
import type { Exact } from './exact.ts';
import type { Act, Notice } from './planning.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { copyOf, installedBy } from './receipts.ts';
import { after } from './settling.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// value: a copy Spwn holds that a step may replace besides the one it names, by the plugin whose record holds its
// receipt, at the version the manager says is to come.
export type Beside = { readonly exact: Exact; readonly row: Install };

// value: what one run of installs asked its managers already: by manager, the names given and what they would replace.
export type Foretold = Map<
    string,
    { readonly moved: readonly Moved[] | undefined; readonly names: ReadonlySet<string> }
>;

// value: what the manager says a command of the names asked would replace, none when it cannot say. That is a step that
// will not run, or whose other copies are then nobody's: none is ever taken for Spwn's by a silence.
async function movedBy(
    context: Context,
    machine: Machine,
    asked: readonly Exact[],
    given: { readonly options: readonly string[]; readonly update: boolean },
): Promise<readonly Moved[] | undefined> {
    const dry = providerOf(asked[0]?.way ?? '')?.dry;
    if (dry === undefined) {
        return undefined;
    }
    const ran = await machine.run(context, ...inC(dry.asks(asked, given))).catch(() => undefined);
    return ran?.exit === 0 ? dry.moves(ran.output) : undefined;
}

// value: a step about to run, among the steps of its run (`acts`), and what that run asked already.
type Running = {
    readonly act: Act;
    readonly acts: readonly Act[];
    readonly foretold: Foretold;
    readonly update: boolean;
};

// invariant: a dry run costs seconds. The installs of a run read one archive, so a manager is asked once for them all;
// when it refuses them together, and for an update, whose packages replace one another, each command is asked alone.
async function replaced(
    context: Context,
    machine: Machine,
    exact: Exact,
    { acts, foretold, update }: Running,
): Promise<readonly Moved[]> {
    const { way } = exact;
    if (!update && foretold.get(way)?.names.has(exact.name) !== true) {
        const others = acts.flatMap((one) => (one.exact?.way === way ? [one.exact] : []));
        const asked = [exact, ...others.filter(({ name }) => name !== exact.name)];
        const names = new Set(asked.map((one) => one.name));
        const all = await movedBy(context, machine, asked, { options: [], update });
        foretold.set(way, { moved: all, names });
    }
    const moved =
        (update ? undefined : foretold.get(way)?.moved) ??
        (await movedBy(context, machine, [exact], { options: [], update }));
    return (moved ?? []).filter((one) => one.name !== exact.name);
}

// value: whether two ways are one manager's: a cask can bring a formula.
function near(one: string, other: string): boolean {
    return one === other || (brewed(one) && brewed(other));
}

// value: the records whose receipt of a name is the copy there now.
async function holding(
    context: Context,
    machine: Machine,
    rows: readonly Install[],
    { name, way }: Pick<Exact, 'name' | 'way'>,
): Promise<readonly Install[]> {
    const found: Install[] = [];
    for (const row of rows) {
        const copy = row.receipts?.find((one) => one.name === name)?.copy;
        if (copy === undefined || !near(row.way, way)) {
            continue;
        }
        if ((await copyOf(context, machine, row.way, name)) === copy) {
            found.push(row);
        }
    }
    return found;
}

// invariant: read just before the command: only a copy that is Spwn's then can still be Spwn's after it. With no other
// receipt in that manager there is none to renew, and the manager is asked nothing.
export async function besideNow(
    context: Context,
    at: At,
    records: ReadonlyMap<string, Install>,
    running: Running,
): Promise<readonly Beside[]> {
    const { exact } = running.act;
    if (exact === undefined || providerOf(exact.way)?.dry === undefined) {
        return [];
    }
    const stored = await recordsOf(context, at.handed, at.machine);
    const rows = stored
        .map((row) => records.get(row.plugin) ?? row)
        .filter((row) => near(row.way, exact.way))
        .filter(({ receipts = [] }) => receipts.some((one) => one.name !== exact.name));
    if (rows.length === 0) {
        return [];
    }
    const moved = await replaced(context, at.machine, exact, running);
    const beside: Beside[] = [];
    for (const { name, to } of moved) {
        for (const row of await holding(context, at.machine, rows, { name, way: exact.way })) {
            beside.push({ exact: { name, version: to, way: row.way }, row });
        }
    }
    return beside;
}

// invariant: a copy Spwn's own command replaced stays Spwn's, by the manager's own words that this command brought it.
// One that moved with no such word is somebody else's.
export async function renewedBeside(
    context: Context,
    at: At,
    records: Map<string, Install>,
    given: { readonly beside: readonly Beside[]; readonly done: Ran },
): Promise<void> {
    const rows = new Map<string, Install>();
    for (const { exact, row } of given.beside) {
        if (installedBy(exact, given.done, true)) {
            const { plugin } = row;
            const now = records.get(plugin) ?? rows.get(plugin) ?? row;
            const next = await after(context, { ...at, update: [] }, now, { capture: true, exact });
            rows.set(plugin, next);
            if (records.has(plugin)) {
                records.set(plugin, next);
            }
        }
    }
}

// value: the sentence of the copies a manager would replace that Spwn did not install, each with both its versions.
function replacing(way: string, foreign: readonly string[], update: boolean): string {
    const it = foreign.length > 1 ? 'them' : 'it';
    const brings = update ? 'update' : 'install';
    return `${managerOf(way)} can also replace ${foreign.join(', ')}: what this ${brings} brings needs ${it}, and Spwn did not install ${it}`;
}

// invariant: a copy Spwn did not install can still be replaced, when what a step brings needs it: a person reads its
// name, and both versions, before they say yes. An install
// asks for all of its names at once, so its sentence is about the whole plan.
export async function saidBeside(
    context: Context,
    at: At & { readonly lists: Lists; readonly update: boolean },
    acts: readonly Act[],
): Promise<readonly Notice[]> {
    const { update } = at;
    const notices: Notice[] = [];
    const named = acts.flatMap(({ exact, plugin }) =>
        exact === undefined ? [] : [{ exact, plugin }],
    );
    for (const way of new Set(named.map((one) => one.exact.way))) {
        const own = named.filter((one) => one.exact.way === way);
        const plugin = own[0]?.plugin ?? '';
        const options = way === 'apt' ? await at.lists.options(context, plugin) : [];
        const asked = own.map((one) => one.exact);
        const all = await movedBy(context, at.machine, asked, { options, update });
        const moved = (all ?? []).filter((one) => asked.every(({ name }) => name !== one.name));
        const rows = moved.length === 0 ? [] : await recordsOf(context, at.handed, at.machine);
        const foreign: string[] = [];
        for (const { from, name, to } of moved) {
            const ours = await holding(context, at.machine, rows, { name, way });
            if (ours.length === 0) {
                foreign.push(`${name} ${from} with ${to}`);
            }
        }
        if (foreign.length > 0) {
            notices.push({ plugin: update ? plugin : '', says: replacing(way, foreign, update) });
        }
    }
    return notices;
}
