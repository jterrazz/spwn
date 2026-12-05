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

// value: whether a page is one of the core's read over every machine: the opening of the Machine tree, never an
// extension.
function isOpening(shown: Shown): boolean {
    return (
        ((shown.every !== undefined && (shown.space ?? '') === '') || shown.group === '') &&
        shown.outline !== true
    );
}

// invariant: a page of the core read over every machine, and a list of the space its brick lists under no title, is an
// entry of the untitled group that opens the Machine tree, before the machines, by its order (QA-REAL part 3, R5).
export function openingPage(pages: readonly Shown[], trees: Trees): void {
    const entries = ordered(pages)
        .filter((shown) => isOpening(shown))
        .map((shown) =>
            entry({ label: shown.title, mark: shown.icon, page: fleet(machineSpace, shown.id) }),
        );
    if (entries.length > 0) {
        trees.machine.push(group({ entries, title: '' }));
    }
}

// value: whether a page of the Machine space a machine reads is listed over every machine, though none was written.
export function isAcross(shown: Shown): boolean {
    return shown.space === machineSpace && shown.read !== undefined && shown.outline !== true;
}

// invariant: every living extension of the Machine space is an entry of the group Extensions, once, by its order, after
// the machines: its page read over every machine, or, for a page read one machine at a time, the page of every machine
// the core writes for it (QA-REAL part 3, R5); the page of an outline too. It opens the page of the space, never a
// machine's.
export function everyPage(pages: readonly Shown[], trees: Trees): void {
    const entries = ordered(pages)
        .filter(
            (shown) =>
                (shown.every !== undefined || shown.outline === true || isAcross(shown)) &&
                !isSpaced(shown) &&
                !isOpening(shown),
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
// opens the page of the space, never a machine's. A list named under no title opens the tree instead.
export function spacedPage(pages: readonly Shown[], trees: Trees): void {
    const titled = new Map<string, Entry[]>();
    for (const shown of ordered(pages)) {
        if (!isSpaced(shown) || isOpening(shown)) {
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
    openingPage(pages, trees);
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
