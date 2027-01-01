import { HOME } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { tabOf } from './modules.ts';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

export type Crumb = { readonly label: string; readonly to?: Route };

const PAGES: Readonly<Partial<Record<Route['page'], string>>> = {
    build: 'Machinefiles',
    compose: 'Machinefile Editor',
    devices: 'Devices',
    extension: 'Extensions',
    extensions: 'Extensions',
    images: 'Machinefiles',
    journal: 'Journal',
    library: 'Machinefiles',
    machines: 'Machines',
    overview: 'Home',
    settings: 'Settings',
};

const CORE_TABS: Readonly<Record<string, string>> = {
    machinefile: 'Machinefile',
    machines: 'Guests',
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
        case 'journal': {
            return [{ label: 'Settings', to: { page: 'settings' } }, { label: 'Journal' }];
        }
        case 'health': {
            return [{ label: 'Home', to: HOME }, { label: 'Health' }];
        }
        case 'rules': {
            return [{ label: 'Home', to: HOME }, { label: 'Rules' }];
        }
        case 'machine': {
            const chain = ofMachine(view, route.machine, route.tab);
            return chain.length ? [{ label: 'Devices', to: { page: 'devices' } }, ...chain] : [];
        }
        case 'compose': {
            return [
                { label: 'Machinefiles', to: { page: 'build', query: {} } },
                { label: 'Machinefile Editor' },
            ];
        }
        case 'library': {
            return [
                { label: 'Machinefiles', to: { page: 'build', query: {} } },
                { label: 'Templates' },
            ];
        }
        case 'extensions': {
            return [{ label: 'Extensions' }];
        }
        case 'extension': {
            return [
                { label: 'Extensions', to: { page: 'extensions' } },
                { label: view.extensions[tabOf(route.id)] ?? tabWord(route.id) },
            ];
        }
        case 'images': {
            return [
                { label: 'Machinefiles', to: { page: 'build', query: {} } },
                { label: 'OS Images' },
            ];
        }
        case 'machinefile': {
            // invariant: a Machinefile's page always names it in its last crumb, by its id while the Library is not read.
            const name = view.machinefiles[route.id] ?? route.id;
            return [{ label: 'Machinefiles', to: { page: 'build', query: {} } }, { label: name }];
        }
        default: {
            const label = PAGES[route.page];
            return label === undefined ? [] : [{ label }];
        }
    }
}
