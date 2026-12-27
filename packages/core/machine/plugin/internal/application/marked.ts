import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Carried, Install } from '../../contract/documents.ts';
import { agents, readersOf } from '../domain/agents.ts';
import { homeOf, pathsOf } from './agentry.ts';
import type { Home } from './agentry.ts';
import { marksOf, takingPaths } from './filing.ts';
import { takenFrom } from './giving.ts';
import { handmadeIn } from './handmade.ts';
import type { Handmade } from './handmade.ts';
import { foundIn } from './owning.ts';
import { errorOf } from './reading.ts';
import { shownNames } from './saying.ts';

// value: one thing Spwn placed in the home: the plugin it came from, the key its file gives it under, and where it is.
type Item = { readonly plugin: string; readonly gives: string; readonly at: string };

function itemsOf(home: Home): readonly Item[] {
    const placed = marksOf(home).map(({ kind, plugin, rel }) =>
        kind === 'default'
            ? { at: rel, gives: 'defaults', plugin }
            : { at: `~/${rel}`, gives: 'files', plugin },
    );
    const given = foundIn(readersOf(agents), home).map((one) => {
        const { plugin } = one.owner;
        return one.kind === 'skill'
            ? { at: `~/${one.folder}/${one.name}`, gives: 'skills', plugin }
            : { at: `the MCP server ${one.name} of ${one.agent}`, gives: 'servers', plugin };
    });
    return [...placed, ...given];
}

// invariant: a plugin that installs no app keeps no record but what it placed in the home, which names it. So the home
// says what such a plugin is there with, read once for them all, and a plugin is told there exactly while its removal
// has something to take back: what is listed can be removed, and what is not cannot.
function placedIn(home: Home): readonly Carried[] {
    const items = itemsOf(home);
    return [...new Set(items.map((one) => one.plugin))]
        .filter((name) => takenFrom(home, { manifest: {}, name }).acts.length > 0)
        .toSorted()
        .map((plugin) => {
            const mine = items.filter((one) => one.plugin === plugin);
            const names = [...new Set(mine.map((one) => one.at))].toSorted();
            const way = [...new Set(mine.map((one) => one.gives))].toSorted().join(', ');
            return { added: names, names, plugin, way };
        });
}

// value: a recorded plugin as a machine carries it, what a script ran said by its number of lines.
export function carriedBy(record: Install): Carried {
    const { added, begun, plugin, way } = record;
    return {
        added: shownNames({ names: added, way }),
        ...(begun === true ? { begun: true } : {}),
        names: shownNames(record),
        plugin,
        way,
    };
}

// value: the plugins a machine carries, what a person changed by hand of what they placed, and why the home could not be
// read when it could not.
export type On = {
    readonly plugins: readonly Carried[];
    readonly handmade: readonly Handmade[];
    readonly unread: readonly string[];
};

// invariant: every plugin of the machine is told once, a recorded one by its record, any other by what it placed, app or
// none, and a list and a page both read it here. A home that cannot be read hides no record: what it leaves unknown is
// said.
export async function carriedOn(
    context: Context,
    machine: Pick<Machine, 'name' | 'run'>,
    records: readonly Install[],
): Promise<On> {
    const recorded = records.map(carriedBy);
    try {
        const home = await homeOf(context, machine, [...pathsOf([], agents), ...takingPaths()]);
        const alone = placedIn(home).filter(
            (one) => !records.some((at) => at.plugin === one.plugin),
        );
        const handmade = await handmadeIn(context, machine, home);
        return { handmade, plugins: [...recorded, ...alone], unread: [] };
    } catch (error) {
        const says = `What plugins placed in the home could not be read, so one that installs no app may be missing: ${errorOf(error).message}`;
        return { handmade: [], plugins: recorded, unread: [says] };
    }
}
