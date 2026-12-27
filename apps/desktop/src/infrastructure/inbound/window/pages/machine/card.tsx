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

// value: the site a sign-in waits at, as its address names it.
const hostOf = (address: string): string => URL.parse(address)?.hostname ?? 'its page';

function Cancel({ acting, id }: { readonly acting: Acting; readonly id: string }): ReactElement {
    const call = { inputs: { id }, name: 'operations.cancel' };
    return (
        <Button
            disabled={acting.closed(call)}
            press={() => {
                acting.run(call);
            }}
            small
        >
            Cancel…
        </Button>
    );
}

// invariant: a sign-in waits for a person, so it says where and never how long; its code stays in its sheet.
function SignInCard({
    cancel,
    label,
    operation,
    page,
}: {
    readonly cancel: null | ReactElement;
    readonly label: string;
    readonly operation: Operation;
    readonly page: NonNullable<Operation['shown']>;
}): ReactElement {
    const { fleet } = usePage();
    const show = fleet.waited?.(operation.id);
    return (
        <section aria-label={label} className="op">
            <div className="hd">
                <Dot tone="busy" />
                <span className="at">
                    <b>{label}</b>
                    <span className="t3 small">{`Waiting for you at ${hostOf(page.address)}`}</span>
                </span>
                <span className="sp" />
                {show === undefined ? null : (
                    <Button press={show} small>
                        Show the code
                    </Button>
                )}
                {cancel}
            </div>
        </section>
    );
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
    const cancel = operation.cancellable ? <Cancel acting={acting} id={operation.id} /> : null;
    if (operation.shown !== undefined) {
        return (
            <SignInCard
                cancel={cancel}
                label={label}
                operation={operation}
                page={operation.shown}
            />
        );
    }
    return (
        <div className="op">
            <div className="hd">
                <Dot tone="busy" />
                <b>{label}</b>
                <span className="sp" />
                <span className="t3 small">{operation.steps[operation.step]?.name ?? ''}</span>
                <span className="mono t3">{elapsed(Math.max(0, now - operation.started))}</span>
                {cancel}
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
