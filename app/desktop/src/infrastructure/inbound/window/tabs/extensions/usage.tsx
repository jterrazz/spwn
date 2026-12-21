import { Chart, Section } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Metric, Span } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { gb, NB } from '../../../../../application/fleet/said.ts';
import { threshold } from '../../parts/activity.ts';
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

function UsageChart({
    fleet,
    machine,
    metric,
    span,
}: {
    readonly fleet: Held['fleet'];
    readonly machine: string;
    readonly metric: Metric;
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
    return (
        <Chart
            axis={[
                `${said.replace(' ', NB)} ago`,
                `max ${cpu ? percent(served.max) : gb(served.max)}`,
                'now',
            ]}
            label={`${cpu ? 'CPU' : 'Memory'} over ${said}`}
            max={served.max}
            say={(value) => (cpu ? percent(value) : gb(value))}
            threshold={cpu ? threshold(served) : served.max * 0.9}
            values={served.bars.map((bar, at) => (gaps.has(at) ? null : bar))}
        />
    );
}

export function Usage({ here }: { readonly here: Here }): ReactElement {
    const [span, setSpan] = useState<Span>('1h');
    const { fleet } = here.held;
    const probe = useMemo(
        () => fleet.usage(here.spot.id, 'cpu', span),
        [fleet, here.spot.id, span],
    );
    const probed = useRead(probe);
    const first = valueOf(probed);
    const power = powerOf(here);
    if (power !== 'on') {
        return (
            <Unserved
                sentence={`It is ${power === 'stopped' ? 'stopped' : 'unreachable'}: nothing to measure.`}
            />
        );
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
    const spans = (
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
    return (
        <>
            <Section
                action={spans}
                pad
                title={here.extension.id === 'activity' ? 'CPU load' : 'CPU'}
                description={
                    here.extension.id === 'activity'
                        ? 'One-minute load across all cores. Above 100% means work is waiting.'
                        : undefined
                }
            >
                <UsageChart fleet={fleet} machine={here.spot.id} metric="cpu" span={span} />
            </Section>
            <Section pad title="Memory">
                <UsageChart fleet={fleet} machine={here.spot.id} metric="memory" span={span} />
            </Section>
        </>
    );
}

// value: the awake value read as the demo's widget says it: "Until 18:00" with the rest of the value under it, or
// value: "Awake now" on a device that answers.
