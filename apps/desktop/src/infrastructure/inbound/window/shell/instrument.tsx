import { Gauge, Trace } from '@spwn/components/graphite';
import { useState } from 'react';

import type { Series } from '../../../../application/fleet/model.ts';
import { lastReadOf } from '../parts/activity.ts';
import { Reading } from '../parts/number.tsx';
import { useActivity } from '../parts/readings.ts';
import { usePage } from './context.tsx';
import { I } from './controls.tsx';

const number = (n: number) => String(Number(n.toFixed(1)));
const clamp = (n: number) => Math.min(1, Math.max(0, n));
function MeterTitle({
    icon,
    title,
    value,
}: {
    icon: string;
    title: string;
    value: React.ReactNode;
}) {
    return (
        <span className="sp-meter-title">
            <span>
                <I n={icon} />
            </span>
            {title}
            <b>{value}</b>
        </span>
    );
}

type Activity = ReturnType<typeof useActivity>;
type MeterProps = {
    activity: Activity;
    visit: (tab: string) => void;
    missing: (series: Series | undefined, pending: boolean) => string;
};

function Sample({ cpu, marker }: { cpu: Series; marker: number }) {
    const { bars } = cpu;
    const span = bars.length - 1 - marker;
    const label =
        cpu.every !== undefined && cpu.every > 0
            ? `${Math.round((span * cpu.every) / 60_000)} min ago`
            : `Sample ${marker + 1}`;
    return (
        <output>
            {label} ·{' '}
            {bars[marker] === undefined || cpu?.gaps?.includes(marker) === true
                ? 'No sample'
                : `${Math.round(bars[marker])}%${
                      cpu?.high?.includes(marker) === true ? ' · Overload' : ''
                  }`}
        </output>
    );
}
type PlotProps = Pick<MeterProps, 'activity' | 'missing'> & { marker: number | undefined };
function Caption({
    activity: { cpu, strain, waiting },
    missing,
    marker,
    measured,
}: PlotProps & { measured: boolean }) {
    return cpu && marker !== undefined && marker >= 0 ? (
        <Sample cpu={cpu} marker={marker} />
    ) : (
        <span className="sp-scale">
            <small>{measured ? 'Last hour' : missing(cpu, waiting.cpu)}</small>
            {measured && strain && <em>{strain}</em>}
        </span>
    );
}
function LoadPlot({ activity, missing, marker }: PlotProps) {
    const { cpu } = activity;
    const bars = cpu?.bars ?? [];
    const load = cpu?.sample?.value;
    const measured = load !== undefined && load !== null;
    return (
        <>
            {' '}
            <MeterTitle
                icon="activity"
                title="CPU"
                value={measured ? <Reading suffix="%" value={Math.round(load)} /> : '—'}
            />
            <span className="sp-plot">
                <Caption
                    activity={activity}
                    marker={marker}
                    measured={measured}
                    missing={missing}
                />
                {cpu && bars.length > 0 && (
                    <>
                        <Trace marker={marker} series={cpu} />
                        <span className="sp-scale sp-axis">
                            <small>−60m</small>
                            <small>−30m</small>
                            <small>Now</small>
                        </span>
                    </>
                )}
            </span>
        </>
    );
}

function LoadMeter({ activity, missing, visit }: MeterProps) {
    const { cpu, strain } = activity;
    const [cursor, setCursor] = useState<number>();
    const bars = cpu?.bars ?? [];
    const marker =
        cursor === undefined
            ? undefined
            : Math.min(bars.length - 1, Math.floor(clamp(cursor) * bars.length));
    return (
        <button
            aria-label="Load"
            className="sp-meter"
            data-meter="cpu"
            data-strain={strain}
            data-stress={strain === 'Overloaded'}
            onBlur={() => {
                setCursor(undefined);
            }}
            onClick={() => {
                visit('usage');
            }}
            onKeyDown={(e) => {
                if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                    e.preventDefault();
                    setCursor(
                        clamp(
                            ((marker ?? bars.length - 1) + 0.5) / Math.max(1, bars.length) +
                                (e.key === 'ArrowRight' ? 1 : -1) / Math.max(1, bars.length),
                        ),
                    );
                } else if (e.key === 'Escape') {
                    setCursor(undefined);
                }
            }}
            onPointerLeave={() => {
                setCursor(undefined);
            }}
            onPointerMove={(e) => {
                if (e.pointerType !== 'touch') {
                    const rect = e.currentTarget
                        .querySelector('.sp-trace')
                        ?.getBoundingClientRect();
                    if (!rect) {
                        return;
                    }
                    setCursor(clamp((e.clientX - rect.x) / Math.max(1, rect.width)));
                }
            }}
        >
            <LoadPlot activity={activity} marker={marker} missing={missing} />
        </button>
    );
}
function MemoryMeter({ activity: { memory, waiting }, missing, visit }: MeterProps) {
    const ram = memory?.sample?.value;
    const total = memory?.max ?? 0;
    return (
        <button
            aria-label="Memory"
            className="sp-meter"
            data-meter="ram"
            onClick={() => {
                visit('usage');
            }}
        >
            <MeterTitle
                icon="memory-stick"
                title="Memory"
                value={ram === null || ram === undefined ? '—' : `${number(ram)} GB`}
            />
            <span className="sp-plot sp-memory">
                {ram !== null && ram !== undefined && total > 0 ? (
                    <>
                        <Gauge ratio={ram / total} />
                        <small>
                            {number(ram)} of {number(total)} GB
                        </small>
                    </>
                ) : (
                    <small>
                        {ram === null || ram === undefined
                            ? missing(memory, waiting.memory)
                            : 'In use'}
                    </small>
                )}
            </span>
        </button>
    );
}
function StorageMeter({ activity: { cpu, waiting }, missing, visit }: MeterProps) {
    const { clock } = usePage();
    const disk = cpu?.disk;
    return (
        <button
            aria-label="Disk"
            className="sp-meter"
            data-meter="disk"
            onClick={() => {
                visit('storage');
            }}
        >
            <MeterTitle
                icon="hard-drive"
                title="Disk"
                value={disk ? `${number(disk.total - disk.free)} GB` : '—'}
            />
            <span className="sp-plot sp-storage">
                {disk && disk.total > 0 ? (
                    <>
                        <small>Storage used</small>
                        <strong>{Math.round(clamp(1 - disk.free / disk.total) * 100)}%</strong>
                        <span aria-hidden className="sp-stripe">
                            <i
                                style={{
                                    width: `${clamp(1 - disk.free / disk.total) * 100}%`,
                                }}
                            />
                        </span>
                        <span className="sp-scale">
                            <small>{lastReadOf(cpu, clock()) ?? 'Available'}</small>
                            <small>{number(disk.free)} GB free</small>
                        </span>
                    </>
                ) : (
                    <small>{missing(cpu, waiting.cpu)}</small>
                )}
            </span>
        </button>
    );
}
export function Instruments({
    id,
    hasActivity,
    hasStorage,
}: {
    id: string;
    hasActivity: boolean;
    hasStorage: boolean;
}) {
    const { open, clock } = usePage();
    const activity = useActivity(id);
    const visit = (tab: string) => {
        open({ page: 'machine', machine: id, tab });
    };
    const missing = (s: Series | undefined, pending: boolean) =>
        pending ? 'Reading…' : (lastReadOf(s, clock()) ?? 'No current reading');

    const props = { activity, missing, visit };
    return (
        <div className="sp-instruments">
            {hasActivity && (
                <>
                    <LoadMeter {...props} />
                    <MemoryMeter {...props} />
                </>
            )}
            {hasStorage && <StorageMeter {...props} />}
        </div>
    );
}
