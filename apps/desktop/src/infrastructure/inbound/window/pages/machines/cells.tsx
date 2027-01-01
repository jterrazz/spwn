import { Dot, HealthCount } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { percent, stamp } from '../../../../../application/fleet/said.ts';
import { barStyle } from '../../parts/activity.ts';
import { StateWord } from '../../parts/state.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Cpu, Gauge, Load } from './load.ts';
import type { Row } from './rows.ts';

const DASH = <span className="none nil">—</span>;

const NOTHING = 'Load, memory and disk: unknown';

const nothing = ({ cpu, disk, memory }: Load): boolean =>
    cpu === undefined && disk === undefined && memory === undefined;

// value: what the name of a figure ends with, when it is not the one of now.
function useDated(): (read: number | undefined) => string {
    const { clock } = usePage();
    return (read) => (read === undefined ? '' : `, last read ${stamp(read, clock())}`);
}

const aged = (name: string, read: number | undefined): string =>
    read === undefined ? name : `${name} old`;

const width = (share: number): string => `${String(Math.min(1, share) * 100)}%`;

// invariant: every row says its state in a word, beside its dot: a lone dot next to a word answers nothing.
// invariant: a machine just spawned settles green with one ripple.
export function StateCell({ row }: { readonly row: Row }): ReactElement {
    // invariant: a machine of a Mac that is away stands under it: the date is on that Mac's own row, said once.
    const word = row.state.key === 'away' && !row.head ? 'Away' : row.state.label;
    if (row.spawned) {
        return (
            <span className="st">
                <i aria-hidden="true" className="dot ripple" data-tone="ok" />
                {word}
            </span>
        );
    }
    // invariant: an overload is said in the row of the machine it slows, never beside the table.
    if (row.state.key === 'running' && row.load.cpu?.strain === 'Overloaded') {
        return <StateWord normal={false} tone="warn" word="Overloaded" />;
    }
    return <StateWord normal={false} tone={row.state.tone} why={row.why} word={word} />;
}

export function ChecksCell({ row }: { readonly row: Row }): ReactElement {
    const { checks } = row;
    switch (checks.kind) {
        case 'checking': {
            return (
                <span className="st">
                    <Dot tone="busy" />
                    Checking…
                </span>
            );
        }
        case 'none': {
            return <span className="t3">No checks</span>;
        }
        case 'unread': {
            // invariant: a machine that is away says so in its state: why nothing checks it is not said a second time.
            return row.state.key === 'away' ? (
                <>
                    {'\u00A0'}
                    <span className="vh-only">Can't check</span>
                </>
            ) : (
                <span className="t3">Can't check</span>
            );
        }
        case 'unmeasured': {
            return DASH;
        }
        default: {
            return (
                <HealthCount
                    failing={checks.failing}
                    pass={checks.pass}
                    title={`${String(checks.pass)} of ${String(checks.total)} checks pass`}
                    total={checks.total}
                />
            );
        }
    }
}

// value: a 3 px meter with no figure: the value is its tooltip and its accessible name.
function Bare({
    alone,
    gauge,
    label,
}: {
    readonly alone: boolean;
    readonly gauge: Gauge | undefined;
    readonly label: string;
}): ReactElement {
    const dated = useDated();
    if (gauge === undefined) {
        return (
            <span className="none nil" title={`${label}: unknown`}>
                —
            </span>
        );
    }
    const said = `${label} ${gauge.text}${dated(gauge.read)}`;
    const meter = (
        <span aria-label={said} className={aged('bm', gauge.read)} data-metric={label} title={said}>
            <b className={gauge.high ? 'hi' : undefined} style={{ width: width(gauge.share) }} />
        </span>
    );
    return alone ? (
        <span className="bmv">
            <span aria-hidden="true" className="mono">
                {percent(gauge.share * 100)}
            </span>
            {meter}
        </span>
    ) : (
        meter
    );
}

function CpuPart({ cpu }: { readonly cpu: Cpu | undefined }): ReactElement {
    const dated = useDated();
    if (cpu === undefined) {
        return (
            <span className="cpus">
                <span />
                <span className="mono">{DASH}</span>
            </span>
        );
    }
    return (
        <span
            className={aged('cpus', cpu.read)}
            title={`CPU load ${percent(cpu.value)}${dated(cpu.read)}`}
        >
            <div aria-hidden="true" className="spark sm">
                {cpu.bars.map((bar, at) => (
                    <i className={bar.tint} key={at} style={barStyle(bar)} />
                ))}
            </div>
            <span className="mono">{percent(cpu.value)}</span>
        </span>
    );
}

// value: the head of the load column names each of its three figures over it.
export function LoadHeads(): ReactElement {
    return (
        <span className="load">
            <span className="cpus">Load</span>
            <span>Memory</span>
            <span>Disk</span>
        </span>
    );
}

// value: the load cell: a CPU spark with its share, then memory and disk as bare meters, their values in tooltips.
export function LoadCell({
    alone,
    load,
}: {
    readonly alone: boolean;
    readonly load: Load;
}): ReactElement {
    // invariant: a row nothing is measured on says so once, under the first of its three figures.
    if (nothing(load)) {
        return (
            <span className="load" title={NOTHING}>
                <CpuPart cpu={undefined} />
            </span>
        );
    }
    return (
        <span className="load">
            <CpuPart cpu={load.cpu} />
            <Bare alone={alone} gauge={load.memory} label="Memory" />
            <Bare alone={alone} gauge={load.disk} label="Disk" />
        </span>
    );
}

// value: a phone's meter: its label, shown on the page's first row only, the share, and a track under it.
function Phone({
    gauge,
    label,
    shown,
}: {
    readonly gauge: Gauge | undefined;
    readonly label: string;
    readonly shown: boolean;
}): ReactElement {
    const dated = useDated();
    const named = <span className={shown ? 'l' : 'l vh-only'}>{label}</span>;
    if (gauge === undefined) {
        return (
            <span className="pmt off" title={`${label}: unknown`}>
                {named} {DASH}
            </span>
        );
    }
    return (
        <span
            className={aged('pmt', gauge.read)}
            title={`${label}: ${gauge.text}${dated(gauge.read)}`}
        >
            {named} {percent(gauge.share * 100)}
            <i>
                <b
                    className={gauge.high ? 'hi' : undefined}
                    style={{ width: width(gauge.share) }}
                />
            </i>
        </span>
    );
}

function cpuGauge(cpu: Cpu | undefined): Gauge | undefined {
    return cpu === undefined
        ? undefined
        : {
              high: cpu.strain === 'Overloaded',
              ...(cpu.read === undefined ? {} : { read: cpu.read }),
              share: cpu.value / 100,
              text: percent(cpu.value),
          };
}

// value: a phone's row: the three meters on one line, under the name.
export function PhoneCell({
    load,
    shown,
}: {
    readonly load: Load;
    readonly shown: boolean;
}): ReactElement {
    // invariant: the first row keeps its three marks even with nothing measured: their names head the rows under it.
    if (nothing(load) && !shown) {
        return (
            <td className="pm">
                <span className="pmt off all" title={NOTHING}>
                    {DASH}
                </span>
            </td>
        );
    }
    return (
        <td className="pm">
            <Phone gauge={cpuGauge(load.cpu)} label="Load" shown={shown} />
            <Phone gauge={load.memory} label="Mem" shown={shown} />
            <Phone gauge={load.disk} label="Disk" shown={shown} />
        </td>
    );
}
