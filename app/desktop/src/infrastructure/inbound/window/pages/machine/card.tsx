import { Button, Dot } from '@spwn/components/graphite';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { elapsed } from '../../../../../application/fleet/said.ts';
import { OperationLine } from '../../parts/operation.tsx';
import type { Acting } from './acting.ts';

// value: how often the card's elapsed time and running segment are read again from the clock, in milliseconds.
const TICK = 1000;

function useNow(clock: () => number): number {
    const [now, setNow] = useState(clock);
    useEffect(() => {
        let ticking: ReturnType<typeof setInterval> | undefined;
        const update = (): void => {
            globalThis.clearInterval(ticking);
            if (!document.documentElement.classList.contains('window-paused')) {
                setNow(clock());
                ticking = globalThis.setInterval(() => {
                    setNow(clock());
                }, TICK);
            }
        };
        document.addEventListener('spwn-window-change', update);
        update();
        return () => {
            document.removeEventListener('spwn-window-change', update);
            globalThis.clearInterval(ticking);
        };
    }, [clock]);
    return now;
}

// invariant: the running segment fills only from a served start and a served usual time; otherwise it stays empty,
// and an unserved usual time weighs its segment as one share of the line, never as progress.
export function OperationCard({
    acting,
    clock,
    operation,
}: {
    readonly acting: Acting;
    readonly clock: () => number;
    readonly operation: Operation;
}): ReactElement {
    const now = useNow(clock);
    const started = servedOf(operation.stepStarted);
    const usual = servedOf(operation.steps[operation.step]?.usual);
    const running = started === undefined || usual === undefined ? 0 : (now - started) / usual;
    const cancel = { inputs: { id: operation.id }, name: 'operations.cancel' };
    return (
        <div className="op">
            <div className="hd">
                <Dot tone="busy" />
                <b>{operation.label}</b>
                <span className="sp" />
                <span className="t3 small">{operation.steps[operation.step]?.name ?? ''}</span>
                <span className="mono t3">{elapsed(Math.max(0, now - operation.started))}</span>
                {operation.cancellable ? (
                    <Button
                        disabled={acting.closed(cancel)}
                        press={() => {
                            acting.run(cancel);
                        }}
                        small
                    >
                        Cancel…
                    </Button>
                ) : null}
            </div>
            <OperationLine
                at={operation.step}
                done={operation.label}
                label={operation.label}
                running={running}
                size="card"
                steps={operation.steps.map((step) => ({
                    name: step.name,
                    usually: servedOf(step.usual) ?? 1,
                }))}
            />
        </div>
    );
}
