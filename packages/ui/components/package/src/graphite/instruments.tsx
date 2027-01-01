import { useId } from 'react';

const clamp = (n: number) => Math.min(1, Math.max(0, n));

function Samples({
    series,
    marker,
    gid,
    step,
    y,
}: Parameters<typeof Trace>[0] & { gid: string; step: number; y: (v: number) => number }) {
    const hot = new Set(series.high);

    const gaps = new Set(series.gaps);
    return (
        <>
            {series.bars.map((v, i) => {
                const w = step * 0.76;
                const h = Math.max(2, 72 - y(v));
                const x = (i + 0.12) * step;
                const rect = {
                    x,
                    y: 72 - h,
                    width: w,
                    height: h,
                    rx: Math.min(w / 2, 3),
                };
                return (
                    <g
                        key={i}
                        opacity={marker === null || marker === undefined || marker === i ? 1 : 0.42}
                    >
                        {marker === i && (
                            <rect
                                fill="var(--subtle)"
                                height="73"
                                rx="2"
                                width={step}
                                x={i * step}
                            />
                        )}
                        {!gaps.has(i) && (
                            <>
                                <rect
                                    className={hot.has(i) ? 'sp-overload' : 'sp-sample'}
                                    {...rect}
                                    fill={hot.has(i) ? 'var(--amber)' : 'currentColor'}
                                />
                                {(marker === i || i === series.bars.length - 1) && (
                                    <rect {...rect} fill={`url(#${gid})`} />
                                )}
                            </>
                        )}
                    </g>
                );
            })}
        </>
    );
}
// invariant: each slot represents exactly one sample. Missing samples keep their place.
export function Trace({
    series,
    marker,
    label,
}: {
    series: {
        readonly bars: readonly number[];
        readonly gaps?: readonly number[] | undefined;
        readonly high?: readonly number[] | undefined;
    };
    readonly marker?: number | undefined;
    readonly label?: string;
}) {
    const gid = useId();
    const gaps = new Set(series.gaps);

    const max = Math.max(100, ...series.bars.filter((_, i) => !gaps.has(i)));
    const step = 300 / Math.max(1, series.bars.length);
    const y = (v: number) => 72 - 66 * clamp(v / max);
    return (
        <svg
            aria-hidden={label === undefined}
            aria-label={label}
            className="sp-trace"
            height="74"
            preserveAspectRatio="none"
            role={label === undefined ? undefined : 'img'}
            viewBox="0 0 300 74"
            width="100%"
        >
            <defs>
                <pattern
                    height="5"
                    id={gid}
                    patternTransform="rotate(42)"
                    patternUnits="userSpaceOnUse"
                    width="5"
                >
                    <rect fill="#fff" height="5" opacity=".52" width="2.3" />
                </pattern>
            </defs>
            {[0, 50, 100].map((n) => (
                <path
                    d={`M0 ${y(n)}H300`}
                    key={n}
                    stroke={n === 100 ? 'var(--t3)' : 'var(--hair)'}
                />
            ))}

            <Samples gid={gid} marker={marker} series={series} step={step} y={y} />
        </svg>
    );
}
const ticks = Array.from({ length: 48 }, (_, i) => i);
export function Gauge({ ratio }: { ratio: number }) {
    return (
        <span className="sp-dial">
            <svg aria-hidden className="sp-ticks" viewBox="0 0 200 122">
                {ticks.map((i) => (
                    <path
                        d="M100 8v16"
                        key={i}
                        stroke={
                            i < Math.round(clamp(ratio) * ticks.length)
                                ? 'currentColor'
                                : 'var(--track)'
                        }
                        strokeLinecap="round"
                        strokeWidth="3.6"
                        style={{ animationDelay: `${i * 7}ms` }}
                        transform={`rotate(${-111 + (222 * i) / (ticks.length - 1)} 100 95)`}
                    />
                ))}
            </svg>
            <strong>{Math.round(clamp(ratio) * 100)}%</strong>
        </span>
    );
}
