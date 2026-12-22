import type { ReactElement } from 'react';

import type { Series } from '../../../../../application/fleet/model.ts';
import { latest, loadState, through } from '../../parts/activity.ts';
import { Reading } from '../../parts/number.tsx';
import { usePage } from '../../shell/context.tsx';

export function Spark({
    series,
    cpu,
}: {
    readonly series: Series;
    readonly cpu: boolean;
}): ReactElement {
    const { clock } = usePage();
    const value = latest(series);
    return (
        <div className="reading">
            <span>{cpu ? 'Load' : 'Memory'}</span>
            <b>
                {value === undefined ? (
                    <span className="t3">{through(series, clock())}</span>
                ) : (
                    <Reading
                        suffix="%"
                        value={Math.round(cpu ? value : (value / series.max) * 100)}
                    />
                )}
            </b>
            {cpu && series.max > 100 && value !== undefined ? (
                <span className="load-state">{loadState(value, series.sample?.high)}</span>
            ) : null}
            <div aria-hidden="true" className="spark">
                {cpu && series.max > 100 ? (
                    <span className="scale-line" style={{ bottom: `${10_000 / series.max}%` }}>
                        <span>100%</span>
                    </span>
                ) : null}
                {series.bars.map((bar, i) => (
                    <i
                        className={
                            series.gaps?.includes(i) === true
                                ? 'gap'
                                : cpu && series.high?.includes(i) === true
                                  ? 'hi'
                                  : undefined
                        }
                        key={i}
                        style={{
                            height:
                                series.gaps?.includes(i) === true
                                    ? 0
                                    : `${String(Math.max(4, (bar / series.max) * 100))}%`,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}
