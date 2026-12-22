import type { Resolved } from '../../../../../application/fleet/levels.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { resolvedOn } from '../../pages/machine/machine.ts';
import { tabOf } from '../../shell/modules.ts';
import type { Around, Body } from './body.ts';
import { spansOf } from './grid.ts';
import type { Size, Spans } from './grid.ts';
import { accountsOf, awakeOf, roomOf } from './levelled.ts';
import { cpuOf, diskOf, lastSeen, memoryOf } from './vitals.ts';

export type { Around, Body } from './body.ts';

export type Widget = Spans & {
    readonly aged?: string;
    readonly body: Body;
    readonly by?: string;
    readonly figure: boolean;
    readonly key: string;
    readonly tab: string;
    readonly title: string;
};

type Kind = {
    readonly body?: (around: Around, resolved: Resolved) => Body;
    readonly extension: string;
    readonly figure: boolean;
    readonly sizes: readonly Size[];
    readonly title: string;
    readonly vital: boolean;
};

const KINDS: Readonly<Record<string, Kind>> = {
    ports: { extension: 'network', title: 'Ports', sizes: ['s', 'm'], figure: false, vital: false },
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
    device: ['cpu', 'memory', 'disk', 'capacity', 'accounts', 'ports', 'awake'],
    machine: ['cpu', 'memory', 'disk', 'accounts', 'ports'],
} as const;

function accountsBody(accounts: NonNullable<Around['accounts']>): Body {
    const signed = accounts.filter((one) => one.signedIn);
    return {
        kind: 'said',
        text: signed.map((one) => one.name).join(', ') || 'No confirmed sign-ins',
        tone: signed.length ? 'ok' : 'off',
        line:
            accounts
                .filter((one) => !one.signedIn)
                .map((one) => `${one.name} · ${one.said}`)
                .join(', ') ||
            (signed[0]?.said ?? ''),
    };
}

function networkBody(network: NonNullable<Around['network']>): Body {
    const outside = network.ports.filter((one) => one.reach !== 'this machine only');
    const review = outside.filter((one) => one.reach === 'needs you');
    return {
        kind: 'said',
        tone: review.length ? 'warn' : 'off',
        text: review.length
            ? `Review ${plural(review.length, 'port')}`
            : outside.length
              ? plural(outside.length, 'listener')
              : network.ports.length
                ? 'Local only'
                : 'No listeners',
        line: review.length
            ? `Other devices may reach ${review
                  .slice(0, 4)
                  .map((one) => String(one.port))
                  .join(', ')}`
            : outside.length
              ? outside
                    .slice(0, 4)
                    .map((one) => String(one.port))
                    .join(' · ')
              : 'No external listeners',
    };
}

function awakeBody(awake: NonNullable<Around['awake']>): Body {
    return {
        kind: 'figure',
        verdict: true,
        figure:
            awake.kept.kind === 'until'
                ? `Until ${awake.kept.at}`
                : awake.kept.kind === 'awake'
                  ? 'Awake now'
                  : 'May sleep',
        line: servedOf(awake.power) ?? '',
    };
}

function measured(key: string, around: Around): Body | undefined {
    const { cpu, memory } = around;
    if (key === 'cpu' && (cpu?.bars.length ?? 0) > 0) {
        return cpuOf(around);
    }
    if (key === 'memory' && (memory?.bars.length ?? 0) > 0) {
        return memoryOf(around);
    }
    if (key === 'disk' && cpu?.disk) {
        return diskOf(around);
    }

    return extraOf(key, around);
}
// invariant: what a place that is away last said is never shown as its present state.
function dated(body: Body, around: Around): Body {
    const line = lastSeen(around);
    if (line === undefined) {
        return body;
    }
    return body.kind === 'said'
        ? { ...body, line, tone: 'off' }
        : { kind: 'figure', line, verdict: true };
}

function extraOf(key: string, around: Around): Body | undefined {
    const { accounts, network, awake } = around;
    if (key === 'accounts' && accounts) {
        return dated(accountsBody(accounts), around);
    }
    if (key === 'ports' && network) {
        return dated(networkBody(network), around);
    }
    if (key === 'awake' && awake) {
        return dated(awakeBody(awake), around);
    }
    return undefined;
}

// invariant: the measurement belongs to the read. Settings can describe a policy even without a reading.
export function widgetsOf(around: Around): readonly Widget[] {
    const shown = ORDER[around.seat.kind].flatMap((key) => {
        const kind = KINDS[key];
        const extension = around.extensions.find((one) => tabOf(one.id) === kind?.extension);
        if (
            !kind ||
            !extension ||
            (key === 'memory' && around.seat.kind === 'device' && around.seat.device.reach !== 'ok')
        ) {
            return [];
        }
        const resolved = resolvedOn(extension, around.seat);
        const read = measured(key, around);
        const body = read ?? (resolved && kind.body?.(around, resolved));
        const aged = read && around.aged?.[key];
        return body ? [{ aged, extension, key, kind, body }] : [];
    });
    const spans = spansOf(shown.map(({ kind }) => kind));
    return shown.map(({ aged, extension, key, kind, body }, at) => ({
        ...(aged === undefined ? {} : { aged }),
        body,
        ...(extension.name === kind.title ? {} : { by: extension.name }),
        figure: kind.figure,
        key,
        tab: tabOf(extension.id),
        title: extension.id === 'activity' && key === 'cpu' ? 'Load' : kind.title,
        ...(spans[at] ?? { w: 12, wm: 12, wp: 12 }),
    }));
}
