import { useState } from 'react';
import type { ReactElement } from 'react';

function percent(share: number): string {
    return `${Math.max(0, Math.min(1, share)) * 100}%`;
}

export function Meter({
    high = false,
    max,
    text,
    value,
    wide = false,
}: {
    readonly high?: boolean;
    readonly max: number;
    readonly text: string;
    readonly value: number;
    readonly wide?: boolean;
}): ReactElement {
    return (
        <span className={wide ? 'meter gb' : 'meter'}>
            <i>
                <b className={high ? 'hi' : undefined} style={{ width: percent(value / max) }} />
            </i>
            <span>{text}</span>
        </span>
    );
}

export type Slot = 'k1' | 'k2' | 'k3' | 'k4' | 'rest';

export type Share = { readonly name: string; readonly share: number };

export function ShareBar({
    adding,
    kept,
    leaving,
    parts,
    size = 'base',
}: {
    readonly adding?: Share | undefined;
    readonly kept?: Share | undefined;
    readonly leaving?: string | undefined;
    readonly parts: readonly (Share & { readonly slot: Slot })[];
    readonly size?: 'base' | 'big' | 'xl';
}): ReactElement {
    return (
        <div className={size === 'base' ? 'share' : `share ${size}`}>
            {parts.map((part) => (
                <i
                    className={part.name === leaving ? 'leave' : undefined}
                    key={part.name}
                    style={{ backgroundColor: `var(--${part.slot})`, width: percent(part.share) }}
                    title={part.name}
                />
            ))}
            {adding === undefined ? null : (
                <i className="new" style={{ width: percent(adding.share) }} title={adding.name} />
            )}
            <i style={{ background: 'none', flex: 1 }} />
            {kept === undefined ? null : (
                <i className="rs" style={{ width: percent(kept.share) }} title={kept.name} />
            )}
        </div>
    );
}

// value: a chart's value that was never measured is null, drawn as a gap and never as a zero.
export type Measured = null | number;

function barTone(threshold: number | readonly number[], value: number, index: number) {
    const high = typeof threshold === 'number' ? value > threshold : threshold.includes(index);
    return high ? 'hi' : undefined;
}

export function Chart({
    axis,
    label,
    max,
    say,
    threshold,
    values,
}: {
    readonly axis: readonly [string, string, string];
    readonly label: string;
    readonly max: number;
    readonly say: (value: number) => string;
    readonly threshold: number | readonly number[];
    readonly values: readonly Measured[];
}): ReactElement {
    const [hovered, hover] = useState<null | number>(null);
    const shown = hovered === null ? null : values[hovered];
    return (
        <div className="chart">
            <div
                aria-label={label}
                className="bars"
                onMouseLeave={() => {
                    hover(null);
                }}
                role="img"
            >
                {values.map((value, at) =>
                    value === null ? (
                        <i className="gap" key={at} />
                    ) : (
                        <i
                            className={barTone(threshold, value, at)}
                            key={at}
                            onMouseEnter={() => {
                                hover(at);
                            }}
                            style={{ height: percent(value / max) }}
                        />
                    ),
                )}
            </div>
            {hovered === null || shown === null || shown === undefined ? null : (
                <span
                    className="ctip"
                    style={{ left: `${((hovered + 0.5) / values.length) * 100}%` }}
                >
                    {say(shown)}
                </span>
            )}
            <div className="axis">
                <span>{axis[0]}</span>
                <span>{axis[1]}</span>
                <span>{axis[2]}</span>
            </div>
        </div>
    );
}

export function HealthCount({
    failing,
    pass,
    title,
    total,
}: {
    readonly failing: boolean;
    readonly pass: number;
    readonly title: string;
    readonly total: number;
}): ReactElement {
    return (
        <span className="hfrac" title={title}>
            <span className="mono">{`${pass}/${total}`}</span>
            <i>
                <b
                    className={failing ? 'hi' : undefined}
                    style={{ width: percent(total ? pass / total : 0) }}
                />
            </i>
        </span>
    );
}

const AROUND = 2 * Math.PI * 9;

export function Ring({
    failing,
    pass,
    total,
}: {
    readonly failing: boolean;
    readonly pass: number;
    readonly total: number;
}): ReactElement {
    const filled = total ? pass / total : 0;
    return (
        <svg aria-hidden="true" className="ring" height="24" viewBox="0 0 24 24" width="24">
            <circle cx="12" cy="12" fill="none" r="9" stroke="var(--s3)" strokeWidth="2.5" />
            <circle
                cx="12"
                cy="12"
                fill="none"
                r="9"
                stroke={failing ? 'var(--warn)' : 'var(--t1)'}
                strokeDasharray={`${(AROUND * filled).toFixed(2)} ${AROUND.toFixed(2)}`}
                strokeLinecap="round"
                strokeWidth="2.5"
                transform="rotate(-90 12 12)"
            />
        </svg>
    );
}
