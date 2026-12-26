import { Chart, Section } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Metric, Series, Span } from '../../../../../application/fleet/model.ts';
import { gb, NB, percent } from '../../../../../application/fleet/said.ts';
import {
    historyOf,
    knownOf,
    lastReadOf,
    latest,
    observed,
    overloadNeeded,
    sinceOf,
    strainOf,
    through,
} from '../../parts/activity.ts';
import type { Strain } from '../../parts/activity.ts';
import { useNow } from '../../parts/aged.ts';
import { Reading } from '../../parts/number.tsx';
import { Unread } from '../../parts/unread.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { whoseOf, Why } from './because.tsx';
import { powerOf, Unserved } from './here.tsx';
import type { Here } from './here.tsx';
import type { Spot } from './spots.ts';

const SPANS: readonly (readonly [Span, string])[] = [
    ['6m', '6 min'],
    ['1h', '1 h'],
    ['24h', '24 h'],
];

function axisName(load: boolean, cpu: boolean): string {
    return load ? 'Load' : cpu ? 'CPU' : 'Memory';
}

function UsageChart({
    served,
    metric,
    load = false,
    span,
}: {
    readonly served: Series;
    readonly metric: Metric;
    readonly load?: boolean;
    readonly span: Span;
}): ReactElement {
    const { clock } = usePage();
    const said = SPANS.find((one) => one[0] === span)?.[1] ?? span;
    const cpu = metric === 'cpu';
    const gaps = new Set(served.gaps);
    const middle = load
        ? `Peak ${percent(Math.max(...served.bars))}`
        : `max ${cpu ? percent(served.max) : gb(served.max)}`;
    const graph = (
        <Chart
            axis={[said.replace(' ', NB), middle, through(served, clock())]}
            label={`${axisName(load, cpu)} over ${said}`}
            line={load && served.cores !== undefined ? 100 : undefined}
            max={served.max}
            say={(value) => (cpu ? percent(value) : gb(value))}
            threshold={cpu ? (served.high ?? []) : served.max * 0.9}
            values={served.bars.map((bar, at) => (gaps.has(at) ? null : bar))}
        />
    );
    return load ? (
        <div className="load-history">
            {graph}
            {served.cores === undefined ? null : <span className="capacity-line">100%</span>}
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
        () => historyOf(fleet, { id: here.spot.id, metric: 'cpu', span }),
        [fleet, here.spot.id, span],
    );
    const ram = useMemo(
        () => historyOf(fleet, { id: here.spot.id, metric: 'memory', span }),
        [fleet, here.spot.id, span],
    );
    const probed = useRead(probe);
    const needs = useRead(fleet.needs);
    const now = useNow();
    const cpu = observed(probed, now);
    const memory = observed(useRead(ram), now);
    const power = powerOf(here);
    if (power !== 'on') {
        return (
            <Unserved
                sentence={`It is ${power === 'stopped' ? 'stopped' : 'away'}: nothing to measure.`}
            />
        );
    }
    if (probed.kind === 'unread') {
        return <Unread read={probed} said={probed.said} />;
    }
    if (probed.kind === 'waiting') {
        return <div aria-busy="true" className="bones" />;
    }
    if (!cpu) {
        return <Unserved sentence={`Activity is unavailable on ${here.spot.name}.`} />;
    }
    if (cpu.bars.length === 0 && (memory?.bars.length ?? 0) === 0) {
        return <Unserved sentence={`No measurements available for ${here.spot.name}.`} />;
    }
    const load = here.extension.id === 'activity';
    const strain = strainOf(
        cpu,
        needs.kind === 'read' && overloadNeeded(needs.value, here.spot.id),
    );
    return (
        <Charts
            cpu={cpu}
            load={load}
            machine={here.within === true ? undefined : here.spot}
            memory={memory}
            setSpan={setSpan}
            span={span}
            strain={strain}
            whose={whoseOf(here.spot)}
        />
    );
}

// value: the answer the page opens on: how hard the machine works now and since when, or when it was last read.
function Current({
    cpu,
    machine,
    strain,
    whose,
}: {
    readonly cpu: Series;
    readonly machine: Spot | undefined;
    readonly strain: Strain | undefined;
    readonly whose: string;
}): ReactElement {
    const { clock } = usePage();
    const value = latest(cpu);
    const known = knownOf(cpu);
    const under =
        strain === 'Overloaded'
            ? sinceOf(cpu, clock())
            : value === undefined
              ? lastReadOf(cpu, clock())
              : undefined;
    return (
        <div>
            <span className="current-load">
                {value === undefined || strain === undefined ? (
                    known === undefined ? (
                        'No reading'
                    ) : (
                        <span className="t3">{percent(known.value)}</span>
                    )
                ) : (
                    <>
                        <span className="strained" data-strain={strain}>
                            {strain}
                        </span>{' '}
                        · <Reading value={Math.round(value)} />%
                    </>
                )}
            </span>
            {under === undefined ? null : <div className="t2">{under}</div>}
            {strain === 'Overloaded' && machine !== undefined ? (
                <Why
                    key={machine.id}
                    machine={machine.id}
                    sampled={cpu.sample?.at ?? 0}
                    whose={whose}
                />
            ) : null}
        </div>
    );
}

function Charts({
    cpu,
    load,
    machine,
    memory,
    span,
    setSpan,
    strain,
    whose,
}: {
    readonly strain: Strain | undefined;
    readonly machine: Spot | undefined;
    readonly cpu: Series;
    readonly memory: Series | undefined;
    readonly span: Span;
    readonly setSpan: (span: Span) => void;
    readonly load: boolean;
    readonly whose: string;
}): ReactElement {
    const lasted =
        (cpu.high?.length ?? 0) > 0 ? ' Solid colour marks an overload that lasted.' : '';
    return (
        <>
            {load ? <Current cpu={cpu} machine={machine} strain={strain} whose={whose} /> : null}
            <Section
                action={<Spans setSpan={setSpan} span={span} />}
                description={
                    load && cpu.cores !== undefined
                        ? `Above 100% means more work than ${whose} can handle at once.${lasted}`
                        : undefined
                }
                pad
                title={load ? 'Load' : 'CPU'}
            >
                {cpu.bars.length ? (
                    <UsageChart load={load} metric="cpu" served={cpu} span={span} />
                ) : null}
            </Section>
            <Section pad title="Memory">
                {memory && memory.bars.length > 0 && memory.max > 0 ? (
                    <UsageChart metric="memory" served={memory} span={span} />
                ) : null}
            </Section>
        </>
    );
}
