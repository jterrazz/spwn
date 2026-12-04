import type { Context } from '../../../../kernel/confirmation/context.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Entry, Group } from '../../../../kernel/page/navigation.ts';
import { entry, group, machinePlace } from '../../../../kernel/page/page.ts';
import { named } from '../domain/name.ts';
import { isOn, isSpaced, ordered } from './shown.ts';
import type { Shown } from './shown.ts';

// value: the words of the tree of one machine, as the demo draws it (plan amendment 145 (a), D10): its way back to
// every machine, its first entry, which opens its place, and the title of the group of its extensions.
export const homeBack = 'All machines';
const homeLabel = 'Home';
const homeMark = 'grid';
const extensionsTitle = 'Its extensions';

function listedOn(shown: Shown): boolean {
    return shown.outline !== true && !isSpaced(shown);
}

async function entriesOf(
    pages: readonly Shown[],
    context: Context,
    machine: string,
    keeps: (shown: Shown) => boolean,
): Promise<Entry[]> {
    const entries: Entry[] = [];
    for (const shown of ordered(pages)) {
        if (keeps(shown) && listedOn(shown) && (await isOn(shown, context, machine))) {
            entries.push(
                entry({ label: shown.title, mark: shown.icon, page: named(machine, shown.id) }),
            );
        }
    }
    return entries;
}

// invariant: the tree of a machine is two groups. The first, untitled, opens on Home, its place, then the pages of the
// core read on it by their order, never a page of the core read over every machine, which its place stands for. The
// second, "Its extensions", lists the pages of the Machine space on there by their order, and is left out when none is.
export async function homeOf(
    pages: readonly Shown[],
    context: Context,
    machine: string,
): Promise<readonly Group[]> {
    const home = entry({ label: homeLabel, mark: homeMark, page: machinePlace(machine) });
    const own = await entriesOf(
        pages,
        context,
        machine,
        (shown) => (shown.space ?? '') === '' && shown.every === undefined,
    );
    const extensions = await entriesOf(
        pages,
        context,
        machine,
        (shown) => shown.space === machineSpace,
    );
    return [
        group({ entries: [home, ...own] }),
        ...(extensions.length === 0
            ? []
            : [group({ entries: extensions, title: extensionsTitle })]),
    ];
}
