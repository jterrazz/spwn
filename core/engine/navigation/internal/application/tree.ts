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
import { isOn, isSpaced, ordered, spaceOf } from './shown.ts';
import type { Shown } from './shown.ts';

// value: the title of the group the pages of every machine are listed under, in the tree of each space.
const everyTitle = 'Extensions';

// value: the mark of the entry of a machine, and the words of its groups. The entry of a page says the icon of its page.
const machineMark = 'machine';
export const fleetTitle = 'Machines';

// value: the groups of the tree of a machine, in their order: the pages of the core and of the Machine space under
// no title, then the ones of each other space under its own.
const grouped: readonly { readonly space: string; readonly title: string }[] = [
    { space: '', title: '' },
    { space: 'machine', title: '' },
    { space: 'agent', title: 'Agent' },
    { space: 'os', title: 'OS' },
];

const spaces = [machineSpace, 'agent', 'os'] as const;

type Space = (typeof spaces)[number];

// value: the groups of the three trees, as they are built.
export type Trees = Record<Space, Group[]>;

export function emptyTrees(): Trees {
    return { agent: [], machine: [], os: [] };
}

function isSpace(space: string): space is Space {
    return spaces.some((one) => one === space);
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

// invariant: a page read over every machine, and the page of an outline, is an entry of the tree of its space,
// once, by its order, under its own group after the machines; it opens the page of its space, never a machine's.
export function everyPage(pages: readonly Shown[], trees: Trees): void {
    for (const space of spaces) {
        const entries = ordered(pages)
            .filter(
                (shown) =>
                    (shown.every !== undefined || shown.outline === true) &&
                    !isSpaced(shown) &&
                    spaceOf(shown) === space,
            )
            .map((shown) =>
                entry({ label: shown.title, mark: shown.icon, page: fleet(space, shown.id) }),
            );
        if (entries.length > 0) {
            trees[space].push(group({ entries, title: everyTitle }));
        }
    }
}

// invariant: a page of a space is an entry of the tree of its space, once, under the group its brick named,
// before the group Extensions; the groups come in the order of their first page, and the pages of a group by
// their order. It opens the page of its space, never a machine's.
export function spacedPage(pages: readonly Shown[], trees: Trees): void {
    const filled = new Map<Group[], Map<string, Entry[]>>();
    for (const shown of ordered(pages)) {
        const space = spaceOf(shown);
        if (!isSpaced(shown) || !isSpace(space)) {
            continue;
        }
        const groups = trees[space];
        const titled = filled.get(groups) ?? new Map<string, Entry[]>();
        filled.set(groups, titled);
        const title = shown.group ?? '';
        let entries = titled.get(title);
        if (entries === undefined) {
            entries = [];
            titled.set(title, entries);
            groups.push(group({ entries, title }));
        }
        entries.push(entry({ label: shown.title, mark: shown.icon, page: fleet(space, shown.id) }));
    }
}

// value: the tree when the machines could not be listed: a group that says why, and the pages of the spaces.
export function fleetUnread(pages: readonly Shown[], error: unknown): Tree {
    const trees = emptyTrees();
    const unread = unreadGroup({ why: from(error).mode.when });
    trees.machine.push(group({ title: fleetTitle, unread }));
    spacedPage(pages, trees);
    everyPage(pages, trees);
    return navigation({ ...trees });
}

// invariant: the pages of one space are listed by their order, and the ones of the core before the ones of the
// Machine space, whatever order the parts were given in. A page whose part is off on the machine is not listed there.
export async function groupsOf(
    pages: readonly Shown[],
    context: Context,
    machine: string,
): Promise<readonly Group[]> {
    const groups: { entries: Entry[]; title: string }[] = [];
    for (const { space, title } of grouped) {
        const entries: Entry[] = [];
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
        const [head] = groups;
        if (entries.length === 0) {
            continue;
        }
        if (title === '' && head !== undefined) {
            head.entries.push(...entries);
        } else {
            groups.push({ entries, title });
        }
    }
    return groups.map((one) => group(one));
}
