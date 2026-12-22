import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { onSeen, unseen } from './unseen.ts';

export function Reading({
    value,
    suffix = '',
}: {
    readonly value: number;
    readonly suffix?: string;
}): ReactElement {
    const [shown, show] = useState(value);
    const current = useRef(value);
    useLayoutEffect(() => {
        const from = current.current;
        if (from === value) {
            return;
        }
        const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
        let frame = 0;
        const settle = () => {
            cancelAnimationFrame(frame);
            current.current = value;
            show(value);
        };
        if (motion.matches || unseen()) {
            settle();
            return;
        }
        const start = performance.now();
        const update = (now: number) => {
            const fraction = Math.min(1, Math.max(0, (now - start) / 240));
            if (fraction === 1) {
                settle();
                return;
            }
            current.current = Math.round(value + (from - value) * (1 - fraction) ** 3);
            show(current.current);
            frame = requestAnimationFrame(update);
        };
        frame = requestAnimationFrame(update);
        motion.addEventListener('change', settle);
        const off = onSeen(settle);
        return () => {
            cancelAnimationFrame(frame);
            motion.removeEventListener('change', settle);
            off();
        };
    }, [value]);
    return <>{`${String(shown)}${suffix}`}</>;
}
