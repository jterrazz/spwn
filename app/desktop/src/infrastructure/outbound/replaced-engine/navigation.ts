import type { Navigation, NavigationEntry, NavigationGroup, Space } from '@spwn/extension';

import { recorded } from './tree.generated.ts';

/**
 * A group of the tree the replaced engine cannot give, as the recording of the bridge holds it: its title, if any,
 * and each entry by its label and its mark.
 */
export type Recorded = {
    readonly entries: readonly { readonly label: string; readonly mark: string }[];
    readonly title?: string;
};

// value: the title of the one group the engine fills, with its Macs and their machines.
const MACHINES = 'Machines';

// value: the data colours a machine's dot takes, in the order machines are listed.
export const COLOURS = [
    'blue',
    'purple',
    'teal',
    'indigo',
    'pink',
    'sky',
    'lilac',
    'slate',
] as const;

function group(space: Space, given: Recorded): NavigationGroup {
    return {
        entries: given.entries.map(({ label, mark }) => ({
            label,
            mark,
            nested: false,
            page: `${space}/${label.toLowerCase()}`,
        })),
        ...(given.title === undefined ? {} : { title: given.title }),
    };
}

type Listing = {
    readonly here: boolean;
    readonly machines: readonly string[];
    readonly name: string;
};

function machines(macs: readonly Listing[], unread: NavigationGroup['unread']): NavigationGroup {
    let listed = 0;
    const entries: NavigationEntry[] = [];
    for (const mac of macs) {
        entries.push({
            label: mac.here ? 'This Mac' : mac.name,
            mark: 'mac',
            nested: false,
            page: `machine/mac:${mac.name}`,
        });
        for (const name of mac.machines) {
            entries.push({
                label: name,
                mark: COLOURS[listed % COLOURS.length] ?? COLOURS[0],
                nested: true,
                page: `machine/vm:${mac.name}/${name}`,
            });
            listed += 1;
        }
    }
    return { entries, title: MACHINES, ...(unread === undefined ? {} : { unread }) };
}

/**
 * The navigation of the three spaces, each group as the recording of the bridge holds it, and the Macs and machines
 * of the engine in the group of the machines; `unread` when the engine has not read them, so the group says so and
 * lists none.
 */
export function navigationOf(
    macs: readonly Listing[],
    unread: NavigationGroup['unread'],
): Navigation {
    const tree = (space: Space): NavigationGroup[] =>
        recorded[space].map((given) =>
            given.title === MACHINES ? machines(macs, unread) : group(space, given),
        );
    return { agent: tree('agent'), machine: tree('machine'), os: tree('os') };
}
