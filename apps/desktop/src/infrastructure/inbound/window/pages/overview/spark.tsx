import type { ReactElement } from 'react';

import type { Series } from '../../../../../application/fleet/model.ts';
import { percent } from '../../../../../application/fleet/said.ts';
import { barStyle, crossed, knownOf, lastReadOf, latest, tintOf } from '../../parts/activity.ts';
import type { Strain } from '../../parts/activity.ts';
import { Reading } from '../../parts/number.tsx';
import { usePage } from '../../shell/context.tsx';

// value: one bar as it is drawn: a gap where nothing was measured, otherwise its height and what the capacity line
// value: makes of it.
function Bar({
    at,
    capacity,
    series,
}: {
    readonly at: number;
    readonly capacity: boolean;
    readonly series: Series;
}): ReactElement {
    if (series.gaps?.includes(at) === true) {
        return <i className="gap" style={{ height: 0 }} />;
    }
    const value = Math.min(series.max, series.bars[at] ?? 0);
    const tint = capacity ? tintOf(value, series.high?.includes(at) === true) : undefined;
    const height = Math.max(4, (value / series.max) * 100);
    return (
        <i
            className={tint}
            style={barStyle({ height, ...(tint === 'peak' ? { line: crossed(value) } : {}) })}
        />
    );
}

// value: the current figure, or the last one read, quiet and dated unless the card dates it, or that there is none.
function Figure({
    cpu,
    dated,
    read,
    series,
}: {
    readonly cpu: boolean;
    readonly dated: string | undefined;
    readonly read: string | undefined;
    readonly series: Series;
}): ReactElement {
    const value = latest(series);
    const share = (one: number) => Math.round(cpu ? one : (one / series.max) * 100);
    if (value !== undefined) {
        return <Reading suffix="%" value={share(value)} />;
    }
    const known = knownOf(series);
    const last = known && percent(share(known.value));
    return (
        <span className="t3" title={read}>
            {[last, read === dated ? undefined : read].filter(Boolean).join(' · ') || 'No reading'}
        </span>
    );
}

// invariant: bars with no current figure are a past the card dates. With no date either, nothing is drawn.
export function Spark({
    series,
    cpu,
    dated,
    strain,
}: {
    readonly series: Series;
    readonly cpu: boolean;
    readonly dated?: string | undefined;
    readonly strain?: Strain | undefined;
}): ReactElement {
    const { clock } = usePage();
    const value = latest(series);
    const read = lastReadOf(series, clock());
    const undated = value === undefined && read === undefined;
    const scaled = cpu && series.max > 100;
    const word = value !== undefined && scaled ? strain : undefined;
    return (
        <div className="reading">
            <span>
                {cpu ? 'Load' : 'Memory'}
                {word === undefined ? null : (
                    <span className="strain" data-strain={strain}>
                        {` ${word}`}
                    </span>
                )}
            </span>
            <b>
                <Figure cpu={cpu} dated={dated} read={read} series={series} />
            </b>
            <div aria-hidden="true" className="spark">
                {scaled && series.cores !== undefined ? (
                    <span className="scale-line" style={{ bottom: `${10_000 / series.max}%` }}>
                        <span>100%</span>
                    </span>
                ) : null}
                {(undated ? [] : series.bars).map((_, at) => (
                    <Bar
                        at={at}
                        capacity={scaled && series.cores !== undefined}
                        key={at}
                        series={series}
                    />
                ))}
            </div>
        </div>
    );
}
