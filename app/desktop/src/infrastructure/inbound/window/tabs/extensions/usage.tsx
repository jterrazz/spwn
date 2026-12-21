import { Chart, Section } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Metric, Span } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { gb, NB } from '../../../../../application/fleet/said.ts';
import { threshold } from '../../parts/activity.ts';
import { useRetry } from '../../parts/wait.tsx';
import { useRead } from '../../shell/context.tsx';
import { powerOf, Unread, Unserved } from './here.tsx';
import type { Here } from './here.tsx';
import { valueOf } from './source.tsx';
import type { Held } from './source.tsx';

const SPANS: readonly (readonly [Span, string])[] = [
    ['6m', '6 min'],
    ['1h', '1 h'],
    ['24h', '24 h'],
];

const percent = (value: number): string => `${Math.round(value)}${NB}%`;

function axisName(load: boolean, cpu: boolean): string {
    return load ? 'Load' : cpu ? 'CPU' : 'Memory';
}

function UsageChart({
    fleet,
    machine,
    metric,
    load = false,
    span,
}: {
    readonly fleet: Held['fleet'];
    readonly machine: string;
    readonly metric: Metric;
    readonly load?: boolean;
    readonly span: Span;
}): null | ReactElement {
    const follow = useMemo(
        () => fleet.usage(machine, metric, span),
        [fleet, machine, metric, span],
    );
    const series = valueOf(useRead(follow));
    const served = series === undefined || isUnserved(series) ? undefined : series;
    if (served === undefined) {
        return null;
    }
    const said = SPANS.find((one) => one[0] === span)?.[1] ?? span;
    const cpu = metric === 'cpu';
    const gaps = new Set(served.gaps);
    const middle = load
        ? `Peak ${percent(Math.max(...served.bars))}`
        : `max ${cpu ? percent(served.max) : gb(served.max)}`;
    const graph = (
        <Chart
            axis={[`${said.replace(' ', NB)} ago`, middle, 'now']}
            label={`${axisName(load, cpu)} over ${said}`}
            max={served.max}
            say={(value) => (cpu ? percent(value) : gb(value))}
            threshold={cpu ? threshold(served) : served.max * 0.9}
            values={served.bars.map((bar, at) => (gaps.has(at) ? null : bar))}
        />
    );
    return load ? (
        <div className="load-history">
            {graph}
            <span className="capacity-line">100%</span>
        </div>
    ) : (
        graph
    );
}

function Spans({
    span,
    setSpan,
}: {
    readonly span: Span;
    readonly setSpan: (span: Span) => void;
}): ReactElement {
    return (
        <div aria-label="Span" className="seg" role="group">
            {SPANS.map(([one, said]) => (
                <button
                    aria-pressed={span === one}
                    key={one}
                    onClick={() => {
                        setSpan(one);
                    }}
                    type="button"
                >
                    {said}
                </button>
            ))}
        </div>
    );
}

export function Usage({ here }: { readonly here: Here }): ReactElement {
    const [span, setSpan] = useState<Span>('1h');
    const { fleet } = here.held;
    const probe = useMemo(
        () => fleet.usage(here.spot.id, 'cpu', span),
        [fleet, here.spot.id, span],
    );
    const [probed, slow] = useRetry(probe);
    const first = valueOf(probed);
    const power = powerOf(here);
    if (power !== 'on') {
        return (
            <Unserved
                sentence={`It is ${power === 'stopped' ? 'stopped' : 'unreachable'}: nothing to measure.`}
            />
        );
    }
    if (slow !== null) {
        return slow;
    }
    if (probed.kind === 'unread') {
        return <Unread said={probed.said} />;
    }
    if (first === undefined) {
        return <div aria-busy="true" className="bones" />;
    }
    if (isUnserved(first)) {
        return <Unserved sentence={`Activity is unavailable on ${here.spot.name}.`} />;
    }
    if (first.bars.length === 0) {
        return <Unserved sentence={`No sample of ${here.spot.name} is kept yet.`} />;
    }
    return (
        <>
            <Section
                action={<Spans setSpan={setSpan} span={span} />}
                description={
                    here.extension.id === 'activity'
                        ? 'Above 100% means more work than this machine can handle at once.'
                        : undefined
                }
                pad
                title={here.extension.id === 'activity' ? 'Load' : 'CPU'}
            >
                <UsageChart
                    fleet={fleet}
                    load={here.extension.id === 'activity'}
                    machine={here.spot.id}
                    metric="cpu"
                    span={span}
                />
            </Section>
            <Section pad title="Memory">
                <UsageChart fleet={fleet} machine={here.spot.id} metric="memory" span={span} />
            </Section>
        </>
    );
}

// value: the awake value read as the demo's widget says it: "Until 18:00" with the rest of the value under it, or
// value: "Awake now" on a device that answers.
