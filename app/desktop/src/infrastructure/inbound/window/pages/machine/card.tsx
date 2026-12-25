import { Button, Dot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { elapsed, usually } from '../../../../../application/fleet/said.ts';
import { actNamed } from '../../../../../application/fleet/underway.ts';
import { useTicks } from '../../parts/aged.ts';
import { OperationLine } from '../../parts/operation.tsx';
import { usePage } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';
import type { Acting } from './acting.ts';

// value: how often the card's elapsed time and running segment are read again from the clock, in milliseconds.
const TICK = 1000;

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
    useTicks(TICK);
    const { fleet } = usePage();
    const whole =
        operation.asked === undefined
            ? undefined
            : usually(servedOf(fleet.usual(operation.asked, operation.part)));
    const now = clock();
    const label = actNamed(operation.label, useNamed());
    const started = servedOf(operation.stepStarted);
    const usual = servedOf(operation.steps[operation.step]?.usual);
    const running = started === undefined || usual === undefined ? 0 : (now - started) / usual;
    const cancel = { inputs: { id: operation.id }, name: 'operations.cancel' };
    return (
        <div className="op">
            <div className="hd">
                <Dot tone="busy" />
                <b>{label}</b>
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
            {whole === undefined ? null : <p className="t3 small">{whole}</p>}
            <OperationLine
                at={operation.step}
                done={label}
                label={label}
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
