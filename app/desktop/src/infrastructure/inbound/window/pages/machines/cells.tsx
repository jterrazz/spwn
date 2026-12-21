import { Dot, HealthCount } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { StateWord } from '../../parts/state.tsx';
import { pct } from './load.ts';
import type { Cpu, Gauge, Load } from './load.ts';
import type { Checked, Row } from './rows.ts';

const DASH = <span className="none nil">—</span>;

const width = (share: number): string => `${String(Math.min(1, share) * 100)}%`;

// invariant: what is normal is silent (F1 A); a machine just spawned settles green with one ripple.
export function StateCell({ row }: { readonly row: Row }): ReactElement {
    const word = row.state.key === 'away' ? 'Unreachable' : row.state.label;
    if (row.spawned) {
        return (
            <span aria-label={word} className="st" role="img" title={word}>
                <i aria-hidden="true" className="dot ripple" data-tone="ok" />
                <span className="vh-only">{word}</span>
            </span>
        );
    }
    return <StateWord normal={row.state.key === 'running'} tone={row.state.tone} word={word} />;
}

export function ChecksCell({ checks }: { readonly checks: Checked }): ReactElement {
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
            return <span className="t3">Can't check</span>;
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
    gauge,
    label,
}: {
    readonly gauge: Gauge | undefined;
    readonly label: string;
}): ReactElement {
    if (gauge === undefined) {
        return (
            <span aria-label={`${label}: unknown`} className="bm off" title={`${label}: unknown`} />
        );
    }
    const said = `${label} ${gauge.text}`;
    return (
        <span aria-label={said} className="bm" title={said}>
            <b className={gauge.high ? 'hi' : undefined} style={{ width: width(gauge.share) }} />
        </span>
    );
}

function CpuPart({ cpu }: { readonly cpu: Cpu | undefined }): ReactElement {
    if (cpu === undefined) {
        return (
            <span className="cpus">
                <span />
                <span className="mono">{DASH}</span>
            </span>
        );
    }
    return (
        <span className="cpus" title={`CPU load ${pct(cpu.value)}`}>
            <div aria-hidden="true" className="spark sm">
                {cpu.bars.map((bar, at) => (
                    <i
                        className={bar.high ? 'hi' : undefined}
                        key={at}
                        style={
                            bar.height === 0
                                ? { visibility: 'hidden' }
                                : { height: `${String(bar.height)}%` }
                        }
                    />
                ))}
            </div>
            <span className="mono">{pct(cpu.value)}</span>
        </span>
    );
}

// value: the load cell: a CPU spark with its share, then memory and disk as bare meters, their values in tooltips.
export function LoadCell({ load }: { readonly load: Load }): ReactElement {
    return (
        <span className="load">
            <CpuPart cpu={load.cpu} />
            <Bare gauge={load.memory} label="Memory" />
            <Bare gauge={load.disk} label="Disk" />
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
    const named = <span className={shown ? 'l' : 'l vh-only'}>{label}</span>;
    if (gauge === undefined) {
        return (
            <span className="pmt off" title={`${label}: unknown`}>
                {named} {DASH}
            </span>
        );
    }
    return (
        <span className="pmt" title={`${label}: ${gauge.text}`}>
            {named} {pct(gauge.share * 100)}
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
        : { high: cpu.high, share: cpu.value / 100, text: pct(cpu.value) };
}

// value: a phone's row: the three meters on one line, under the name.
export function PhoneCell({
    load,
    shown,
}: {
    readonly load: Load;
    readonly shown: boolean;
}): ReactElement {
    return (
        <td className="pm">
            <Phone gauge={cpuGauge(load.cpu)} label="Load" shown={shown} />
            <Phone gauge={load.memory} label="Mem" shown={shown} />
            <Phone gauge={load.disk} label="Disk" shown={shown} />
        </td>
    );
}
