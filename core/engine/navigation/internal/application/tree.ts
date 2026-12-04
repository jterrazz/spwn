import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Entry, Group } from '../../../../kernel/page/navigation.ts';
import {
    entry,
    group,
    machinePlace,
    navigation,
    note,
    quantity,
    unread as unreadGroup,
} from '../../../../kernel/page/page.ts';
import type { Navigation as Tree } from '../../../../kernel/page/page.ts';
import { fleet, named } from '../domain/name.ts';
import { isOn, isSpaced, ordered } from './shown.ts';
import type { Shown } from './shown.ts';

// value: the title of the group the pages of every machine are listed under, in the tree of each space.
const everyTitle = 'Extensions';

// value: the mark of the entry of a machine, and the words of its groups. The entry of a page says the icon of its page.
const machineMark = 'machine';
export const fleetTitle = 'Machines';

// value: the pages of the tree of a machine, in their order: the ones of the core, then the ones of the Machine space.
const grouped: readonly string[] = ['', machineSpace];

// invariant: the tree holds the three spaces the desktop switches between, and the Agent and OS spaces hold no page in
// beta 1.0 (DECISIONS "beta 1.0 is the Machine domain alone"): their trees are empty, and the desktop draws a page of
// its own for each, "coming", that asks the engine nothing.
export type Trees = {
    readonly agent: readonly Group[];
    readonly machine: Group[];
    readonly os: readonly Group[];
};

export function emptyTrees(): Trees {
    return { agent: [], machine: [], os: [] };
}

// value: the entry of a machine in the tree, with what waits on it beside it, urgent, when anything does.
export function machineEntry(machine: string, count: number): Entry {
    return entry({
        label: machine,
        mark: machineMark,
        page: machinePlace(machine),
        ...(count > 0
            ? { note: note({ amount: quantity({ unit: 'count', value: count }), urgent: true }) }
            : {}),
    });
}

// invariant: a page read over every machine, and the page of an outline, is an entry of the Machine tree, once, by its
// order, under its own group after the machines; it opens the page of the space, never a machine's.
export function everyPage(pages: readonly Shown[], trees: Trees): void {
    const entries = ordered(pages)
        .filter(
            (shown) => (shown.every !== undefined || shown.outline === true) && !isSpaced(shown),
        )
        .map((shown) =>
            entry({ label: shown.title, mark: shown.icon, page: fleet(machineSpace, shown.id) }),
        );
    if (entries.length > 0) {
        trees.machine.push(group({ entries, title: everyTitle }));
    }
}

// invariant: a page of the space is an entry of the Machine tree, once, under the group its brick named, before the
// group Extensions; the groups come in the order of their first page, and the pages of a group by their order. It
// opens the page of the space, never a machine's.
export function spacedPage(pages: readonly Shown[], trees: Trees): void {
    const titled = new Map<string, Entry[]>();
    for (const shown of ordered(pages)) {
        if (!isSpaced(shown)) {
            continue;
        }
        const title = shown.group ?? '';
        let entries = titled.get(title);
        if (entries === undefined) {
            entries = [];
            titled.set(title, entries);
            trees.machine.push(group({ entries, title }));
        }
        entries.push(
            entry({ label: shown.title, mark: shown.icon, page: fleet(machineSpace, shown.id) }),
        );
    }
}

// value: the group that says why the machines could not be listed, under the title given, none beside the machines that
// are there whatever the others answer.
export function fleetRefused(error: unknown, title?: string): Group {
    return group({
        ...(title === undefined ? {} : { title }),
        unread: unreadGroup({ why: from(error).mode.when }),
    });
}

// value: the tree when the machines could not be listed: a group that says why, and the pages of the spaces.
export function fleetUnread(pages: readonly Shown[], error: unknown): Tree {
    const trees = emptyTrees();
    trees.machine.push(fleetRefused(error, fleetTitle));
    spacedPage(pages, trees);
    everyPage(pages, trees);
    return navigation({ ...trees });
}

// invariant: the pages of a machine are listed by their order, the ones of the core before the ones of the Machine
// space, whatever order the parts were given in, in one group. A page whose part is off on the machine is not listed
// there.
export async function groupsOf(
    pages: readonly Shown[],
    context: Context,
    machine: string,
): Promise<readonly Group[]> {
    const entries: Entry[] = [];
    for (const space of grouped) {
        for (const shown of ordered(pages)) {
            if (
                (shown.space ?? '') === space &&
                shown.outline !== true &&
                !isSpaced(shown) &&
                (await isOn(shown, context, machine))
            ) {
                entries.push(
                    entry({ label: shown.title, mark: shown.icon, page: named(machine, shown.id) }),
                );
            }
        }
    }
    return entries.length === 0 ? [] : [group({ entries, title: '' })];
}
