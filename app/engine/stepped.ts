import type { Operation, Step } from '@spwn/core/engine/engine/contract/operations';
import type { Measure } from '@spwn/core/kernel/call/progress';

// value: the steps of an operation once the step that runs ended as said, the others as they stood.
export function stepsEnded(steps: readonly Step[], state: string): readonly Step[] {
    return steps.map((one) => (one.state === 'running' ? { ...one, state } : one));
}

// invariant: a step begun ends the one that ran before it, done, and runs until the next begins or its operation ends.
export function withStep(one: Operation, name: string): Operation {
    return { ...one, steps: [...stepsEnded(one.steps, 'done'), { name, state: 'running' }] };
}

// invariant: a measure is the running step's alone: none when no step runs, or when it says what that step's measure
// already says, so a watcher is told a measure only when it is new.
export function measuredBy(one: Operation, measure: Measure): Operation | undefined {
    const at = one.steps.findLastIndex((step) => step.state === 'running');
    const step = one.steps[at];
    const was = step?.measure;
    if (step === undefined) {
        return undefined;
    }
    if (was?.kind === measure.kind && was.value === measure.value && was.size === measure.size) {
        return undefined;
    }
    return { ...one, steps: one.steps.with(at, { ...step, measure }) };
}
