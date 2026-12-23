import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { resolvedOn } from '../../pages/machine/machine.ts';
import { tabOf } from '../../shell/modules.ts';
import { isUnknown } from './body.ts';
import type { Around, Body } from './body.ts';
import { spansOf } from './grid.ts';
import type { Size, Spans } from './grid.ts';
import { accountsOf, awakeOf, roomOf } from './levelled.ts';
import { cpuOf, diskOf, memoryOf } from './vitals.ts';

export type { Around, Body } from './body.ts';

export type Widget = Spans & {
    readonly aged?: string;
    readonly body: Body;
    readonly by?: string;
    // value: what a place that is away last said, drawn as known and not as its present state.
    readonly dim?: true;
    readonly figure: boolean;
    readonly key: string;
    // value: the tab its title opens; a figure of Spwn's own has none.
    readonly tab?: string;
    readonly title: string;
};

type Kind = {
    readonly body?: (around: Around, resolved: Resolved) => Body;
    // value: the extension that measures it; none when it is drawn from the machines themselves.
    readonly extension?: string;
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
    capacity: { figure: false, sizes: ['l'], title: 'Capacity', vital: true },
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
const quieted = (body: Body, { seat }: Around): Body =>
    seat.device.reach === 'away' && body.kind === 'said' ? { ...body, tone: 'off' } : body;

function extraOf(key: string, around: Around): Body | undefined {
    const { accounts, network, awake } = around;
    if (key === 'accounts' && accounts) {
        return quieted(accountsBody(accounts), around);
    }
    if (key === 'ports' && network) {
        return quieted(networkBody(network), around);
    }
    if (key === 'awake' && awake) {
        return quieted(awakeBody(awake), around);
    }
    return undefined;
}

// invariant: on a place that is away what is known comes first, and the cards with nothing known close the grid.
function knownFirst<T extends { readonly body: Body }>(
    shown: readonly T[],
    away: boolean,
): readonly T[] {
    return away
        ? shown.toSorted((a, b) => Number(isUnknown(a.body)) - Number(isUnknown(b.body)))
        : shown;
}

// invariant: the memory given to machines is drawn only where the device says how much it has.
function capacityOf(key: string, around: Around): Body | undefined {
    return key === 'capacity' && servedOf(around.seat.device.memory) !== undefined
        ? roomOf(around)
        : undefined;
}

type Listed = {
    readonly aged?: string;
    readonly body: Body;
    readonly extension?: Extension;
    readonly key: string;
    readonly kind: Kind;
};

// invariant: the measurement belongs to the read. Settings can describe a policy even without a reading.
function exposedOf(key: string, kind: Kind, around: Around): readonly Listed[] {
    const { device, kind: place } = around.seat;
    const extension = around.extensions.find((one) => tabOf(one.id) === kind.extension);
    const unheard = key === 'memory' && place === 'device' && device.reach !== 'ok';
    if (!extension || unheard) {
        return [];
    }
    const resolved = resolvedOn(extension, around.seat);
    const read = measured(key, around);
    const body = read ?? (resolved && kind.body?.(around, resolved));
    const aged = read && around.aged?.[key];
    return body ? [{ ...(aged === undefined ? {} : { aged }), body, extension, key, kind }] : [];
}

function listedOf(key: string, around: Around): readonly Listed[] {
    const kind = KINDS[key];
    if (kind === undefined) {
        return [];
    }
    const body = capacityOf(key, around);
    return body === undefined ? exposedOf(key, kind, around) : [{ body, key, kind }];
}

export function widgetsOf(around: Around): readonly Widget[] {
    const away = around.seat.device.reach === 'away';
    const listed = ORDER[around.seat.kind].flatMap((key) => listedOf(key, around));
    const shown = knownFirst(listed, away);
    const spans = spansOf(shown.map(({ kind }) => kind));
    return shown.map(({ aged, extension, key, kind, body }, at) => ({
        ...(aged === undefined ? {} : { aged }),
        body,
        ...(away ? { dim: true } : {}),
        ...(extension === undefined
            ? {}
            : {
                  ...(extension.name === kind.title ? {} : { by: extension.name }),
                  tab: tabOf(extension.id),
              }),
        figure: kind.figure,
        key,
        title: extension?.id === 'activity' && key === 'cpu' ? 'Load' : kind.title,
        ...(spans[at] ?? { w: 12, wm: 12, wp: 12 }),
    }));
}
