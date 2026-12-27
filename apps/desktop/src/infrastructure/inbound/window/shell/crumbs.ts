import { HOME } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

export type Crumb = { readonly label: string; readonly to?: Route };

const PAGES: Readonly<Partial<Record<Route['page'], string>>> = {
    devices: 'Devices',
    extension: 'Extensions',
    extensions: 'Extensions',
    images: 'Library',
    journal: 'Journal',
    library: 'Library',
    machines: 'Machines',
    overview: 'Command post',
    settings: 'Settings',
};

const CORE_TABS: Readonly<Record<string, string>> = {
    machinefile: 'Machinefile',
    machines: 'Machines',
    overview: 'Overview',
};

// invariant: the last crumb names the tab shown, never another tab's name.
function tabWord(tab: string): string {
    return `${tab.charAt(0).toUpperCase()}${tab.slice(1)}`;
}

function overview(machine: string): Route {
    return { machine, page: 'machine', tab: 'overview' };
}

// value: a computer still being made is on this Mac, under the name its owner gave it.
function ofMaking(view: ShellView, machine: string, tab: string): readonly Crumb[] {
    const name = view.creating?.[machine];
    if (name === undefined) {
        return [];
    }
    const here = view.devices.find((device) => device.local);
    return [
        ...(here === undefined ? [] : [{ label: here.name, to: overview(here.id) }]),
        { label: name, to: overview(machine) },
        { label: CORE_TABS[tab] ?? tabWord(tab) },
    ];
}

function ofMachine(view: ShellView, machine: string, tab: string): readonly Crumb[] {
    const device = deviceOf(view, machine);
    if (device === undefined) {
        return ofMaking(view, machine, tab);
    }
    const named = device.machines.find((each) => each.id === machine);
    const label = CORE_TABS[tab] ?? view.extensions[tab] ?? tabWord(tab);
    const own = { label: named?.name ?? device.name, to: overview(machine) };
    const head = named === undefined ? [] : [{ label: device.name, to: overview(device.id) }];
    return [...head, own, { label }];
}

export function crumbs(route: Route, view: ShellView): readonly Crumb[] {
    switch (route.page) {
        case 'health': {
            return [{ label: 'Command post', to: HOME }, { label: 'Health' }];
        }
        case 'rules': {
            return [{ label: 'Command post', to: HOME }, { label: 'Rules' }];
        }
        case 'machine': {
            return ofMachine(view, route.machine, route.tab);
        }
        case 'machinefile': {
            // invariant: a Machinefile's page always names it in its last crumb, by its id while the Library is not read.
            const name = view.machinefiles[route.id] ?? route.id;
            return [{ label: 'Library', to: { page: 'library', query: {} } }, { label: name }];
        }
        default: {
            const label = PAGES[route.page];
            return label === undefined ? [] : [{ label }];
        }
    }
}
