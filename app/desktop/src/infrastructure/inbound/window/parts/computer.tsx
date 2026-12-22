import { Dot } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Series } from '../../../../application/fleet/model.ts';
import { gb, NB } from '../../../../application/fleet/said.ts';
import { latest } from './activity.ts';
import { useActivity } from './readings.ts';

// value: a computer as one card: asleep before it exists, waking while it is made or stopped on the way, live once
// value: it runs.
export function Computer({
    actions,
    aside,
    life,
    line,
    mark,
    says,
    title,
}: {
    readonly actions?: ReactNode;
    readonly aside?: ReactNode;
    readonly life: 'asleep' | 'live' | 'waking';
    readonly line?: ReactNode;
    readonly mark: ReactNode;
    readonly says: ReactNode;
    readonly title: string;
}): ReactElement {
    return (
        <header className="computer" data-life={life}>
            <div className="computer-main">
                <span className="entry-mark">{mark}</span>
                <h1>{title}</h1>
                <p>
                    {life === 'live' ? <Dot tone="ok" /> : null}
                    {says}
                </p>
                <div className="computer-acts">{actions}</div>
            </div>
            {aside}
            {line}
        </header>
    );
}

const HEIGHT = 32;

// value: the least the load line spans, in percent, so a computer at rest is not drawn as a busy one.
const QUIET = 25;

// invariant: a sample that was missed cuts the line, never a drawn guess.
export function pathOf({ bars, gaps = [], max }: Pick<Series, 'bars' | 'gaps' | 'max'>): string {
    const missed = new Set(gaps);
    let down = false;
    return bars
        .flatMap((value, at) => {
            if (missed.has(at)) {
                down = false;
                return [];
            }
            const y = HEIGHT - 1 - (Math.min(value, max) / Math.max(max, 1)) * (HEIGHT - 2);
            const word = `${down ? 'L' : 'M'}${String(at)} ${y.toFixed(1)}`;
            down = true;
            return [word];
        })
        .join('');
}

function Vital({
    name,
    said,
    series,
}: {
    readonly name: string;
    readonly said: string;
    readonly series: Series;
}): ReactElement {
    return (
        <div>
            <span>{name}</span>
            <span>{said}</span>
            <svg
                aria-hidden="true"
                preserveAspectRatio="none"
                viewBox={`0 0 ${String(Math.max(1, series.bars.length - 1))} ${String(HEIGHT)}`}
            >
                <path
                    d={pathOf(series)}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                />
            </svg>
        </div>
    );
}

// invariant: a figure not read yet is not drawn.
export function Vitals({ id }: { readonly id: string }): null | ReactElement {
    const { cpu, memory } = useActivity(id);
    const [load, held] = [latest(cpu), latest(memory)];
    if (load === undefined && held === undefined) {
        return null;
    }
    return (
        <div className="vitals">
            {cpu === undefined || load === undefined ? null : (
                <Vital
                    name="Load"
                    said={`${String(Math.round(load))}${NB}%`}
                    series={{ ...cpu, max: Math.max(QUIET, ...cpu.bars) }}
                />
            )}
            {memory === undefined || held === undefined ? null : (
                <Vital
                    name="Memory"
                    said={`${gb(Number(held.toFixed(1)))} of ${gb(memory.max)}`}
                    series={memory}
                />
            )}
        </div>
    );
}
