import { useId } from 'react';

function Finish({ prefix }: { prefix: string }) {
    return (
        <defs>
            <linearGradient id={`${prefix}metal`}>
                <stop stopColor="#98989e" />
                <stop offset=".04" stopColor="#d2d2d4" />
                <stop offset=".5" stopColor="#f4f4f4" />
                <stop offset=".585" stopColor="#ceced0" />
                <stop offset=".65" stopColor="#93939b" />
                <stop offset=".96" stopColor="#b2b2b6" />
                <stop offset="1" stopColor="#71717a" />
            </linearGradient>
            <linearGradient id={`${prefix}graphite`} x1="0" x2="1" y2="1">
                <stop stopColor="#747474" />
                <stop offset=".55" stopColor="#363636" />
                <stop offset="1" stopColor="#151515" />
            </linearGradient>
            <linearGradient id={`${prefix}ceramic`} x1=".8" x2=".28" y2="1">
                <stop stopColor="#ffffff" />
                <stop offset=".25" stopColor="#f9f9f9" />
                <stop offset=".8" stopColor="#dedede" />
                <stop offset="1" stopColor="#bbbbbb" />
            </linearGradient>
            <linearGradient id={`${prefix}edge`}>
                <stop stopColor="#8c8c8c" />
                <stop offset=".05" stopColor="#cccccc" />
                <stop offset=".48" stopColor="#eeeeee" />
                <stop offset=".585" stopColor="#cacaca" />
                <stop offset=".68" stopColor="#737373" />
                <stop offset="1" stopColor="#bababa" />
            </linearGradient>
            <linearGradient id={`${prefix}glass`}>
                <stop stopColor="#19181a" />
                <stop offset=".5" stopColor="#403d43" />
                <stop offset=".62" stopColor="#1c1b20" />
                <stop offset=".94" stopColor="#0d0e10" />
                <stop offset="1" stopColor="#262732" />
            </linearGradient>
            <radialGradient id={`${prefix}shade`}>
                <stop stopColor="#000000" stopOpacity=".36" />
                <stop offset="1" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
            <pattern height="5" id={`${prefix}mesh`} patternUnits="userSpaceOnUse" width="5">
                <circle cx="2" cy="2" fill="#121216" r="1.25" />
            </pattern>
        </defs>
    );
}
function Ports({ active, paint }: { active: boolean; paint: (name: string) => string }) {
    return (
        <>
            <g transform="matrix(1 .39 0 1 49 112)">
                <rect fill="#0c0c0f" height="6" rx="3" stroke="#646165" width="33" />
                <rect fill="#111116" height="6" rx="3" stroke="#646165" width="13" x="42" />
                <circle cx="151" cy="4" fill="#111" r="5" />
                <circle cx="151" cy="4" fill={active ? '#6dffba' : '#888'} r="2.8" />
            </g>
            <rect
                fill={paint('mesh')}
                height="15"
                transform="matrix(1 -.5 0 1 267 162)"
                width="98"
                x="0"
                y="0"
            />
        </>
    );
}
function Vents() {
    return (
        <g transform="matrix(1 -.49 0 1 269 164)">
            {Array.from({ length: 22 }, (_, i) => (
                <rect
                    fill="#111111"
                    height="12"
                    key={i}
                    opacity=".47"
                    rx="1.1"
                    width="2.2"
                    x={i * 4.4}
                />
            ))}
        </g>
    );
}
// value: the three physical layers separate on focus. SVG coordinates share a single projection.
export function Computer({ active, host, mac }: { mac?: boolean; active: boolean; host: boolean }) {
    const key = useId();
    const paint = (name: string) => `url(#${key}${name})`;
    const top =
        'M 38 93 Q21 85 40 77 L154 29 Q171 22 192 29 L365 85 Q390 94 369 105 L258 160 Q238 170 215 162 Z';
    const wall =
        'M30 85 Q30 90 38 93 L215 162 Q238 170 258 160 L369 105 Q378 100 378 94 L378 122 Q378 129 369 133 L258 188 Q238 198 215 190 L38 121 Q30 118 30 111Z';
    return (
        <svg
            aria-hidden
            className="sp-computer"
            data-host={host}
            data-mac={mac === true && !host}
            data-powered={active}
            viewBox="0 -6 410 277"
        >
            <Finish prefix={key} />
            <ellipse cx="204" cy="193" fill={paint('shade')} rx="211" ry="76" />
            <g transform="translate(0 53)">
                <path d={wall} fill={paint('glass')} />
                <path d={top} fill="#111115" />
            </g>
            <g transform="translate(0 43)">
                <path d={wall} fill={paint('metal')} />
                <path d={top} fill="#e1e2e4" stroke="#fff" />
            </g>
            <g className="sp-middle">
                <g transform="translate(0 25)">
                    <path d={wall} fill={paint('glass')} />
                    <path d={top} fill="#212124" stroke="#777" />

                    <Ports active={active} paint={paint} />
                </g>
            </g>
            <g className="sp-cover">
                <path d={wall} fill={paint(host ? 'glass' : 'edge')} />
                <path
                    d={top}
                    fill={host ? paint('graphite') : paint('ceramic')}
                    stroke="#fff9"
                    strokeWidth="1.4"
                />
                <g fill={host ? '#eee' : '#121212'} transform="matrix(1 .35 -1 .47 202 92)">
                    <path d="M-25 16 L-22 -8 Q-20 -28 0 -28 Q20 -28 22 -8 L25 16 Q26 27 16 22 L6 17 Q0 14 -6 17 L-16 22 Q-26 27 -25 16" />
                    <circle cx="6" cy="-7" fill={host ? '#383838' : '#eeeeee'} r="10" />
                    <circle cx="8" cy="-8" r="6" />
                </g>
                <Vents />
            </g>
        </svg>
    );
}

export function Mini({ host, mac }: { host: boolean; mac: boolean }) {
    const tint = host ? '#555555' : mac ? '#797979' : '#aaaaaa';
    return (
        <svg aria-hidden className="sp-mini" viewBox="0 0 36 32">
            <path
                d="M2 13v7q0 2 3 3l11 5q2 1 4 0l11-5q3-1 3-3v-7"
                fill="#222222"
                stroke="#888888"
                strokeWidth=".7"
            />
            <path d="M2 10v6q0 2 3 3l11 5q2 1 4 0l11-5q3-1 3-3v-6" fill={tint} />
            <path d="M18 22v3l14-6 2-3v-6" fill="#121619" opacity=".23" />
            <path
                d="M4 9 16 4q2-1 4 0l12 5q4 2 0 4l-12 5q-2 1-4 0L4 13q-4-2 0-4"
                fill={host ? '#818181' : mac ? '#b3b3b3' : '#eeeeee'}
                stroke="#1112"
                strokeWidth=".7"
            />
            <ellipse cx="18" cy="11" fill="#111111" opacity=".75" rx="3" ry="1.7" />
        </svg>
    );
}
