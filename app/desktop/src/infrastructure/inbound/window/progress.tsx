import { useContext, useEffect, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { RowBone } from '../../../../../../ui/components/package/src/index.ts';
import { measured, notMade, standing, unended } from '../../../application/operations/state.ts';
import type { Operation } from '../../../application/operations/state.ts';
import { Named } from './engine-line.ts';

// value: how often the time an operation has run is said again while it runs, in milliseconds.
const TICK = 1000;

/** A time run, in the window's words: seconds under a minute, then minutes and seconds. */
export function elapsedSaid(ms: number): string {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    if (seconds < 60) {
        return `${String(seconds)} s`;
    }
    return `${String(Math.floor(seconds / 60))} min ${String(seconds % 60)} s`;
}

// invariant: the one clock of the progress: it says the time since the operation started, again each second while it
// invariant: runs; nothing else of the progress is read from it, so no share is ever drawn from time.
function useElapsed(operation: Operation): number {
    const [now, tick] = useState(() => Date.now());
    const runs = unended(operation);
    useEffect(() => {
        const ticking = runs
            ? setInterval(() => {
                  tick(Date.now());
              }, TICK)
            : undefined;
        return () => {
            clearInterval(ticking);
        };
    }, [runs]);
    return (operation.ended ?? now) - operation.started;
}

// value: how a step's state is said beside its name.
const STEPPED: Readonly<Record<string, string>> = {
    done: 'done',
    failed: 'failed',
    running: 'running',
    skipped: 'skipped',
    waits: 'waits',
};

/**
 * The progress of one operation, drawn from its document alone (LONG-ACTIONS section 5.1, 3): its label and where it
 * stands in words, a bar while it runs, determinate only from the measure its running step's source gave, with
 * `aria-valuenow` set from that measure alone, and indeterminate otherwise beside the time it has run; its steps as a
 * list; and what can be done with it, `actions`. `why` is the engine's own sentence of its failure, when heard.
 */
export function Progress({
    actions,
    operation,
    why,
}: {
    readonly actions?: ReactNode;
    readonly operation: Operation;
    readonly why?: string | undefined;
}): ReactElement {
    const elapsed = useElapsed(operation);
    const app = useContext(Named);
    const runs = unended(operation);
    const share = measured(operation.steps.find((step) => step.state === 'running'));
    return (
        <div aria-label={operation.label} className="op" data-state={operation.state} role="group">
            <div className="op-head">
                <b>{operation.label}</b>
                <span className="op-said">{standing(operation, why, app)}</span>
                {runs ? <span className="op-time">{elapsedSaid(elapsed)}</span> : undefined}
            </div>
            {runs ? (
                <div
                    aria-label={operation.label}
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={share}
                    className={share === undefined ? 'op-bar op-unknown' : 'op-bar'}
                    role="progressbar"
                >
                    {share === undefined ? <i /> : <i style={{ width: `${String(share)}%` }} />}
                </div>
            ) : undefined}
            {operation.steps.length === 0 ? undefined : (
                <ol className="op-steps">
                    {operation.steps.map((step) => (
                        <li data-state={step.state} key={step.name}>
                            <span>{step.name}</span>
                            <span className="op-said">{STEPPED[step.state] ?? step.state}</span>
                        </li>
                    ))}
                </ol>
            )}
            {actions === undefined ? undefined : <div className="op-acts">{actions}</div>}
        </div>
    );
}

/**
 * The skeleton row of a machine being made, under its `label`: where its make stands while it runs, then "Not made"
 * with why, a restart named by the app the window is drawn in.
 */
export function Making({
    label,
    making,
    why,
}: {
    readonly label: string;
    readonly making: Operation;
    readonly why?: string | undefined;
}): ReactElement {
    const app = useContext(Named);
    const runs = unended(making);
    return (
        <RowBone
            busy={runs}
            label={label}
            said={runs ? `Making · ${standing(making)}` : notMade(making, why, app)}
        />
    );
}
