import type { Resolved } from '../../../../../application/fleet/levels.ts';
import { resolvedOn } from '../../pages/machine/machine.ts';
import type { Around, Body } from './body.ts';
import { spansOf } from './grid.ts';
import type { Size, Spans } from './grid.ts';
import { accountsOf, awakeOf, backupOf, roomOf } from './levelled.ts';
import { cpuOf, diskOf, memoryOf } from './vitals.ts';

export type { Around, Body, Segment } from './body.ts';

export type Widget = Spans & {
    readonly body: Body;
    readonly by?: string;
    readonly figure: boolean;
    readonly key: string;
    readonly tab: string;
    readonly title: string;
};

type Kind = {
    readonly body: (around: Around, resolved: Resolved) => Body;
    readonly extension: string;
    readonly figure: boolean;
    readonly sizes: readonly Size[];
    readonly title: string;
    readonly vital: boolean;
};

const KINDS: Readonly<Record<string, Kind>> = {
    accounts: {
        body: accountsOf,
        extension: 'accounts',
        figure: false,
        sizes: ['s', 'm', 'l'],
        title: 'Accounts',
        vital: false,
    },
    awake: {
        body: awakeOf,
        extension: 'awake',
        figure: false,
        sizes: ['s', 'm'],
        title: 'Awake',
        vital: false,
    },
    backup: {
        body: backupOf,
        extension: 'backups',
        figure: false,
        sizes: ['s', 'm', 'l'],
        title: 'Last backup',
        vital: false,
    },
    capacity: {
        body: roomOf,
        extension: 'virtual',
        figure: false,
        sizes: ['m', 'l'],
        title: 'Capacity',
        vital: true,
    },
    cpu: {
        body: cpuOf,
        extension: 'usage',
        figure: true,
        sizes: ['s', 'm'],
        title: 'CPU',
        vital: true,
    },
    disk: {
        body: diskOf,
        extension: 'storage',
        figure: true,
        sizes: ['s', 'm'],
        title: 'Disk',
        vital: true,
    },
    memory: {
        body: memoryOf,
        extension: 'usage',
        figure: true,
        sizes: ['s', 'm'],
        title: 'Memory',
        vital: true,
    },
};

// value: the widgets of each kind of place, in their order on the grid.
const ORDER = {
    device: ['cpu', 'disk', 'capacity', 'accounts', 'backup', 'awake'],
    machine: ['cpu', 'memory', 'disk', 'accounts', 'backup'],
} as const;

// invariant: a widget shows only when the extension that exposes it is set on the place; its title opens that
// extension's tab, and the extension's name is said beside it only when the title does not say it.
export function widgetsOf(around: Around): readonly Widget[] {
    const shown = ORDER[around.seat.kind].flatMap((key) => {
        const kind = KINDS[key];
        const extension = around.extensions.find((one) => one.id === kind?.extension);
        const resolved = resolvedOn(extension, around.seat);
        return kind === undefined || extension === undefined || resolved === undefined
            ? []
            : [{ extension, key, kind, resolved }];
    });
    const spans = spansOf(shown.map(({ kind }) => kind));
    return shown.map(({ extension, key, kind, resolved }, at) => ({
        body: kind.body(around, resolved),
        ...(extension.name === kind.title ? {} : { by: extension.name }),
        figure: kind.figure,
        key,
        tab: extension.id,
        title: kind.title,
        ...(spans[at] ?? { w: 12, wm: 12, wp: 12 }),
    }));
}
