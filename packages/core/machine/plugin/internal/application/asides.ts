import { witnessOf } from '../../../../engine/host/told.ts';
import type { Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Dry, Moved } from '../../contract/provider.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { holding, rehearsed } from './alongside.ts';
import type { At } from './alongside.ts';
import type { Lists } from './archive.ts';
import { managerOf } from './exact.ts';
import type { Exact } from './exact.ts';
import { journaled } from './noting.ts';
import type { Act, Notice } from './planning.ts';
import { recordsOf } from './reading.ts';

// value: `asked` for an update a person asks for, never the one of a file a machine follows.
type Asked = At & { readonly asked?: boolean; readonly lists: Lists; readonly update: boolean };

// value: the status of a command of a manager that is not there.
const missing = 127;

// value: the sentence of the copies a manager would replace that Spwn did not install, each with both its versions.
function replacing(way: string, foreign: readonly string[], update: boolean): string {
    const it = foreign.length > 1 ? 'them' : 'it';
    const brings = update ? 'update' : 'install';
    return `${managerOf(way)} can also replace ${foreign.join(', ')}: what this ${brings} brings needs ${it}, and Spwn did not install ${it}`;
}

// value: the sentence of the copies of Spwn's own that an update moves and that none asked for.
function carrying(way: string, ours: readonly string[]): string {
    const it = ours.length > 1 ? 'them' : 'it';
    return `${managerOf(way)} also moves ${ours.join(', ')}, installed by Spwn: what this update brings needs ${it}`;
}

// value: the sentence of a manager that did not say what else an install would replace.
function doubting(way: string): string {
    return `${managerOf(way)} did not say what else this install would replace: it may replace copies Spwn did not install`;
}

// value: the sentence of the packages in the way of an install, which Spwn never lets a manager remove.
function obstructed(way: string, removed: readonly string[]): string {
    return `${managerOf(way)} would have to remove ${removed.join(', ')} for this install, which Spwn never lets it do, so the install will fail`;
}

type Others = { readonly foreign: readonly string[]; readonly ours: readonly string[] };

// value: the copies a dry run says it would replace that are not of the names asked, by whether a receipt of Spwn's
// holds them.
async function othersOf(
    context: Context,
    at: At,
    asked: readonly Exact[],
    all: readonly Moved[],
): Promise<Others> {
    const way = asked[0]?.way ?? '';
    const moved = all.filter((one) => asked.every(({ name }) => name !== one.name));
    const rows = moved.length === 0 ? [] : await recordsOf(context, at.handed, at.machine);
    const others = { foreign: [] as string[], ours: [] as string[] };
    for (const { from, name, to } of moved) {
        const held = await holding(context, at.machine, rows, { name, way });
        if (held.length === 0) {
            others.foreign.push(`${name} ${from} with ${to}`);
        } else {
            others.ours.push(`${name} ${from} to ${to}`);
        }
    }
    return others;
}

// value: a sentence beside the steps of a plan, and whether it is only of copies Spwn did not install.
type Aside = { readonly copies: boolean; readonly says: string };

// value: a dry run that could not be asked at all.
const unasked: Ran = { exit: 1, output: '' };

// value: what stands in the way of an install, by the packages its dry run would remove.
function obstacle(dry: Dry, way: string, { output }: Ran): Aside | undefined {
    const removed = dry.removes?.(output) ?? [];
    return removed.length === 0 ? undefined : { copies: false, says: obstructed(way, removed) };
}

// invariant: a dry run that failed or ended with no word leaves its doubt. A manager that is not there yet holds nothing
// to replace, so it leaves none.
function doubt(dry: Dry, way: string, { exit, output }: Ran): Aside | undefined {
    const heard = exit === 0 && output.trim() !== '' && dry.moves(output) !== undefined;
    return heard || exit === missing ? undefined : { copies: true, says: doubting(way) };
}

// value: the sentence of the names asked that bring a Node of their manager's own beside the one of the machine.
function nodeBeside(dry: Dry, way: string, { exit, output }: Ran): Aside | undefined {
    const names = exit === 0 ? (dry.node?.(output) ?? []) : [];
    const says = `${managerOf(way)} also installs its own Node, which ${names.join(', ')} needs: a terminal may find that one before another`;
    return names.length === 0 ? undefined : { copies: false, says };
}

// value: the copies a dry run says it would replace: those Spwn did not install, and for an update a person asks for,
// those it did.
async function replacement(
    context: Context,
    at: Asked,
    asked: readonly Exact[],
    moved: readonly Moved[],
): Promise<readonly Aside[]> {
    const { foreign, ours } = await othersOf(context, at, asked, moved);
    const way = asked[0]?.way ?? '';
    return [
        ...(foreign.length === 0
            ? []
            : [{ copies: true, says: replacing(way, foreign, at.update) }]),
        ...(at.asked !== true || ours.length === 0
            ? []
            : [{ copies: false, says: carrying(way, ours) }]),
    ];
}

// value: what one manager's dry run of the names asked says beside them. An update says the copies it moves alone.
async function asidesOf(
    context: Context,
    at: Asked,
    asked: readonly Exact[],
    options: readonly string[],
): Promise<readonly Aside[]> {
    const { update } = at;
    const way = asked[0]?.way ?? '';
    const dry = providerOf(way)?.dry;
    if (dry === undefined) {
        return [];
    }
    const ran = (await rehearsed(context, at.machine, asked, { options, update })) ?? unasked;
    const moved = (ran.exit === 0 ? dry.moves(ran.output) : undefined) ?? [];
    if (update) {
        return await replacement(context, at, asked, moved);
    }
    const unsure = obstacle(dry, way, ran) ?? doubt(dry, way, ran);
    if (unsure !== undefined) {
        return [unsure];
    }
    const said = await replacement(context, at, asked, moved);
    const brings = nodeBeside(dry, way, ran);
    return brings === undefined ? said : [...said, brings];
}

// invariant: a copy Spwn did not install can still be replaced, when what a step brings needs it: a person reads its
// name, and both versions, before they say yes, or that its manager did not say. An install asks for all of its names
// at once, so its sentence is about the whole plan. A sentence of such copies is told by its kind to the witness of the
// plan, since on a machine nobody used yet they are its image's; one of a package to remove never is.
export async function saidBeside(
    context: Context,
    at: Asked,
    acts: readonly Act[],
): Promise<readonly Notice[]> {
    const notices: Notice[] = [];
    const named = acts.flatMap(({ exact, plugin }) =>
        exact === undefined ? [] : [{ exact, plugin }],
    );
    for (const way of new Set(named.map((one) => one.exact.way))) {
        const own = named.filter((one) => one.exact.way === way);
        const plugin = own[0]?.plugin ?? '';
        const options = way === 'apt' ? await at.lists.options(context, plugin) : [];
        const asked = own.map((one) => one.exact);
        for (const aside of await asidesOf(context, at, asked, options)) {
            const notice = { plugin: at.update ? plugin : '', says: aside.says };
            notices.push(journaled(context, notice));
            if (aside.copies) {
                witnessOf(context)?.replaces(aside.says);
            }
        }
    }
    return notices;
}
