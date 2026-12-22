import { witnessOf } from '../../../../engine/host/told.ts';
import type { Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Moved } from '../../contract/provider.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { holding, rehearsed } from './alongside.ts';
import type { At } from './alongside.ts';
import type { Lists } from './archive.ts';
import { managerOf } from './exact.ts';
import type { Exact } from './exact.ts';
import { journaled } from './noting.ts';
import type { Act, Notice } from './planning.ts';
import { recordsOf } from './reading.ts';

type Asked = At & { readonly lists: Lists; readonly update: boolean };

// value: the status of a command of a manager that is not there.
const missing = 127;

// value: the sentence of the copies a manager would replace that Spwn did not install, each with both its versions.
function replacing(way: string, foreign: readonly string[], update: boolean): string {
    const it = foreign.length > 1 ? 'them' : 'it';
    const brings = update ? 'update' : 'install';
    return `${managerOf(way)} can also replace ${foreign.join(', ')}: what this ${brings} brings needs ${it}, and Spwn did not install ${it}`;
}

// value: the sentence of a manager that did not say what else an install would replace.
function doubting(way: string): string {
    return `${managerOf(way)} did not say what else this install would replace: it may replace copies Spwn did not install`;
}

// value: the sentence of the packages in the way of an install, which Spwn never lets a manager remove.
function obstructed(way: string, removed: readonly string[]): string {
    return `${managerOf(way)} would have to remove ${removed.join(', ')} for this install, which Spwn never lets it do, so the install will fail`;
}

// value: the copies a dry run says it would replace that are not of the names asked, and that no receipt of Spwn's holds.
async function foreignOf(
    context: Context,
    at: At,
    asked: readonly Exact[],
    all: readonly Moved[],
): Promise<readonly string[]> {
    const way = asked[0]?.way ?? '';
    const moved = all.filter((one) => asked.every(({ name }) => name !== one.name));
    const rows = moved.length === 0 ? [] : await recordsOf(context, at.handed, at.machine);
    const foreign: string[] = [];
    for (const { from, name, to } of moved) {
        const ours = await holding(context, at.machine, rows, { name, way });
        if (ours.length === 0) {
            foreign.push(`${name} ${from} with ${to}`);
        }
    }
    return foreign;
}

// value: what a dry run leaves in doubt of an install: nothing when its manager is not there yet, since it then holds
// nothing to replace, and a doubt when it failed or ended with no word.
function doubted(ran: Ran | undefined, moved: readonly Moved[] | undefined): boolean {
    return ran?.exit !== missing && (moved === undefined || ran?.output.trim() === '');
}

// value: what one manager's dry run of the names asked says beside them: the sentence, and whether it is only of copies
// Spwn did not install; none when it says nothing.
async function asideOf(
    context: Context,
    at: Asked,
    asked: readonly Exact[],
    options: readonly string[],
): Promise<undefined | { readonly copies: boolean; readonly says: string }> {
    const { update } = at;
    const way = asked[0]?.way ?? '';
    const dry = providerOf(way)?.dry;
    if (dry === undefined) {
        return undefined;
    }
    const ran = await rehearsed(context, at.machine, asked, { options, update });
    const removed = update ? [] : (dry.removes?.(ran?.output ?? '') ?? []);
    if (removed.length > 0) {
        return { copies: false, says: obstructed(way, removed) };
    }
    const moved = ran?.exit === 0 ? dry.moves(ran.output) : undefined;
    if (!update && doubted(ran, moved)) {
        return { copies: true, says: doubting(way) };
    }
    const foreign = await foreignOf(context, at, asked, moved ?? []);
    return foreign.length === 0
        ? undefined
        : { copies: true, says: replacing(way, foreign, update) };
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
        const aside = await asideOf(context, at, asked, options);
        if (aside !== undefined) {
            const notice = { plugin: at.update ? plugin : '', says: aside.says };
            notices.push(journaled(context, notice));
            if (aside.copies) {
                witnessOf(context)?.replaces(aside.says);
            }
        }
    }
    return notices;
}
