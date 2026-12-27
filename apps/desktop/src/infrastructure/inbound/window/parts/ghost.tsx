import { useId, useState } from 'react';
import type { ReactElement } from 'react';

export type Pose = 'breath' | 'fill' | 'look' | 'sleep';

// value: the 2026-11-13 mascot, a one-eyed ghost drawn on 96 units, whose eye is the dot.
const BODY =
    'M24 72 V44 A24 24 0 0 1 72 44 V72 A8 8 0 0 1 56 72 A8 8 0 0 1 40 72 A8 8 0 0 1 24 72 Z';
// value: the icons' stroke, 1.4 px at the drawn size.
const STROKE = 1.4;
const UNITS = 96;

function Fill({ clip }: { readonly clip: string }): ReactElement {
    return (
        <rect
            className="gf"
            clipPath={`url(#${clip})`}
            fill="var(--busy)"
            height="60"
            opacity=".35"
            stroke="none"
            width="56"
            x="20"
            y="20"
        />
    );
}

// invariant: a ghost is still as it is first drawn, and moves once each time its pose turns, never by itself. It breathes
// invariant: while what it says is still being read: the first answer, however late, tells its pose and turns nothing.
function useTurned(pose: Pose): boolean {
    const [drawn, draw] = useState({ pose, turned: false });
    const turned = drawn.turned || (drawn.pose !== pose && drawn.pose !== 'breath');
    if (drawn.pose !== pose) {
        draw({ pose, turned });
    }
    return turned;
}

export function Ghost({
    name,
    pose,
    size,
}: {
    readonly name?: string | undefined;
    readonly pose: Pose;
    readonly size: 20 | 64 | 120;
}): ReactElement {
    const clip = useId();
    const turned = useTurned(pose);
    const named =
        name === undefined ? { 'aria-hidden': true } : { 'aria-label': name, role: 'img' };
    return (
        <svg
            {...named}
            className={`ghost ${pose}${turned ? ' turned' : ''}`}
            fill="none"
            height={size}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={((STROKE * UNITS) / size).toFixed(2)}
            viewBox="0 0 96 96"
            width={size}
        >
            <defs>
                <clipPath id={clip}>
                    <path d={BODY} />
                </clipPath>
            </defs>
            <g transform="rotate(-9 48 48)">
                <g className="gb">
                    {pose === 'fill' ? <Fill clip={clip} /> : null}
                    <path d={BODY} />
                    {pose === 'sleep' ? (
                        <path className="eye" d="M49 46h12" />
                    ) : (
                        <circle
                            className="eye"
                            cx="55"
                            cy="45"
                            fill="currentColor"
                            r="8"
                            stroke="none"
                        />
                    )}
                </g>
            </g>
        </svg>
    );
}
