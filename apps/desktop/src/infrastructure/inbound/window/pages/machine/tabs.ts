import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { extensionIcon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { tabOf } from '../../shell/modules.ts';
import type { Tabbed, TabModule } from '../../shell/modules.ts';
import { idOf } from './machine.ts';
import type { Seat } from './machine.ts';

export type TabItem = {
    readonly count?: number;
    readonly extension: boolean;
    readonly icon?: IconName;
    readonly id: string;
    readonly label: string;
};

// value: the names of Spwn's own tabs, in their order after Overview.
const CORE: readonly (readonly [id: string, label: string])[] = [
    ['machinefile', 'Machinefile'],
    ['machines', 'Machines'],
];

export const tabbedOf = (seat: Seat): Tabbed => ({
    device: seat.kind === 'device',
    id: idOf(seat),
    system: seat.kind === 'device' ? undefined : servedOf(seat.machine.system),
});

// value: why a tab opened by its address is not listed here: whom its extension is for.
export function keptFrom(
    modules: readonly TabModule[],
    seat: Seat,
    extensions: readonly Extension[],
    tab: string,
): string | undefined {
    const only = modules.find((one) => one.id === tab && !one.applies(tabbedOf(seat)))?.only;
    const extension = extensions.find((one) => tabOf(one.id) === tab);
    return only === undefined || extension === undefined
        ? undefined
        : `${extension.name} is for ${only}.`;
}

const rankOf = (order: readonly string[], id: string): number => {
    const at = order.indexOf(id);
    return at === -1 ? order.length : at;
};

// invariant: the tabs come from the registry and the fleet: Overview, then Spwn's own tabs that apply, then one per
// invariant: extension the fleet serves that applies, in the fleet's order of its extensions. A tab no served extension backs is never listed, so none is drawn blank;
// invariant: a served extension with a page and no tab of its own is listed where it applies, its tab drawn by the
// invariant: generic one.
export function tabItemsOf(
    modules: readonly TabModule[],
    seat: Seat,
    extensions: readonly Extension[],
    failing: number,
): readonly TabItem[] {
    const tabbed = tabbedOf(seat);
    const applying = modules.filter((one) => one.applies(tabbed));
    const coreOrder = CORE.map(([id]) => id);
    const core = applying
        .filter((one) => one.kind === 'core' && one.id !== 'overview')
        .toSorted(
            (a, b) => rankOf(coreOrder, a.id) - rankOf(coreOrder, b.id) || a.id.localeCompare(b.id),
        )
        .map((one): TabItem => {
            const label = CORE.find(([id]) => id === one.id)?.[1] ?? capital(one.id);
            const count = one.id === 'machinefile' && failing > 0 ? { count: failing } : {};
            return { ...count, extension: false, id: one.id, label };
        });
    const order = extensions.map((one) => tabOf(one.id));
    const served = new Map(extensions.map((one) => [tabOf(one.id), one]));
    const own = new Set(modules.map((one) => one.id));
    const generic = extensions
        .filter(
            (one) =>
                one.tab &&
                !own.has(tabOf(one.id)) &&
                (seat.kind === 'device' || servedOf(one.deviceOnly) !== true),
        )
        .map((one) => ({ id: tabOf(one.id) }));
    const added = [
        ...applying.filter((one) => one.kind === 'extension' && served.has(one.id)),
        ...generic,
    ]
        .map((one): TabItem => {
            const extension = served.get(one.id);
            const icon = extensionIcon(extension?.icon);
            return {
                extension: true,
                ...(icon === undefined ? {} : { icon }),
                id: one.id,
                label: extension?.name ?? capital(one.id),
            };
        })
        .toSorted((a, b) => rankOf(order, a.id) - rankOf(order, b.id));
    return [{ extension: false, id: 'overview', label: 'Overview' }, ...core, ...added];
}
