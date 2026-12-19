import { from } from '../../../../kernel/failure/mode.ts';
import type { Button } from '../../../../kernel/page/button.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Entry, Group, Marked } from '../../../../kernel/page/navigation.ts';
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
import { fleet } from '../domain/name.ts';
import { isSpaced, ordered } from './shown.ts';
import type { Shown } from './shown.ts';

// value: the title of the group the pages of every machine are listed under, in the tree of each space.
const everyTitle = 'Extensions';

// value: the words of the groups of the machines. The entry of a page says the icon of its page.
export const fleetTitle = 'Machines';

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

// value: the entry of a machine in the tree, said by its title when it has one, else by its name, marked as its kind
// is, with what waits on it beside it, urgent, when anything does.
export function machineEntry(
    machine: string,
    count: number,
    marked: Marked,
    title?: string,
): Entry {
    return entry({
        label: title ?? machine,
        ...marked,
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

// value: the group that says why the machines could not be listed, with the button that would change it when one is
// known, under the title given, none beside the machines that are there whatever the others answer.
export function fleetRefused(error: unknown, remedy: Button | undefined, title?: string): Group {
    return group({
        ...(title === undefined ? {} : { title }),
        unread: unreadGroup({ remedy, why: from(error).mode.when }),
    });
}

// value: the tree when the machines could not be listed: a group that says why, with its remedy when one is known,
// and the pages of the spaces.
export function fleetUnread(
    pages: readonly Shown[],
    error: unknown,
    remedy: Button | undefined,
): Tree {
    const trees = emptyTrees();
    openingPage(pages, trees);
    trees.machine.push(fleetRefused(error, remedy, fleetTitle));
    spacedPage(pages, trees);
    everyPage(pages, trees);
    return navigation({ ...trees });
}
