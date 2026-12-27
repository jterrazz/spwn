import { interrupted } from '@spwn/core/engine/engine/contract';
import type { Operation, Step, Target } from '@spwn/core/engine/engine/contract/operations';
import { answered, stopped, unanswered, unbegun } from '@spwn/core/engine/link/contract';
import { underwayOf } from '@spwn/core/extension/display';
import type { Measure, Shown } from '@spwn/core/kernel/call/progress';
import { FailureError, held } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';

// value: why an operation's work ended: it returned, it threw, it threw once a cancel was asked, or it threw because
// the engine ended under it. An act that halts says itself, by the code it threw, whether its cancel is what ended it.
export type End =
    | {
          readonly by: 'engine' | 'work';
          readonly error: unknown;
          readonly halts?: boolean;
          readonly kind: 'threw';
      }
    | { readonly kind: 'returned' };

// value: the calls whose operation can be cancelled while it runs: a build and a fetch, whose child is killed and its
// guest removed, a make, which takes its record back, and a sign-in, whose program is ended in its machine.
export const cancellable = new Set([
    'accounts.sign-in',
    'images.build',
    'images.update',
    'machines.create',
]);

// value: what an operation is called in the window, from its call and its target alone.
export function labelOf(call: string, target: Target): string {
    return underwayOf(call, target.name);
}

// invariant: what a step shows a person is theirs while it waits for them: nothing it showed stays once it ended.
export function unshown({ shown: _shown, ...step }: Step): Step {
    return step;
}

// value: an operation whose cancel is asked: what it showed is gone at once.
export function cancellingOf(one: Operation): Operation {
    return { ...one, state: 'cancelling', steps: one.steps.map(unshown) };
}

// value: the steps of an operation once the step that runs ended as said, the others as they stood.
export function stepsEnded(steps: readonly Step[], state: string): readonly Step[] {
    return steps.map((one) => (one.state === 'running' ? { ...unshown(one), state } : one));
}

// value: whether a code says that a cancel ended the work, here or on a far Mac: `image.cancelled`, `link.stopped`.
export function cancels(code: string): boolean {
    return code === stopped.code || code === unbegun.code || /[.-]cancelled(?:-|$)/u.test(code);
}

// value: whether a code says that what a cancel had to end may still run: `accounts.not-ended`.
function outlives(code: string): boolean {
    return /[.-]not-ended$/u.test(code);
}

// value: whether an error holds, however deep, the word of a far Mac that did not end the work by the cancel, or of a
// machine that did not confirm it.
function beyond(error: unknown): boolean {
    for (let at = error; at instanceof Error;) {
        if (!(at instanceof FailureError)) {
            at = at.cause;
        } else if (
            [unanswered.code, answered.code].includes(at.mode.code) ||
            outlives(at.mode.code)
        ) {
            return true;
        } else {
            at = at.unwrap();
        }
    }
    return false;
}

// value: the place of a file and nothing after it, a space in it only before a capital, as in `Application Support`.
const PLACE = /^\/\S*(?: [A-Z]\S*)*$/u;

// value: a failure as a person reads it, one sentence: of its cause, neither the code nor the place of a file.
function sentence(failure: FailureError): string {
    const code = held(failure.unwrap())?.mode.code;
    const cause = failure
        .said()
        .split(': ')
        .filter((part) => part !== code && !PLACE.test(part));
    const said = [failure.mode.when, failure.subject, ...cause]
        .filter((part) => part !== '')
        .join(': ');
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[!.?]$/u.test(said) ? '' : '.'}`;
}

// invariant: the state an operation ends in: `done` when its work returned; `cancelled` only when it threw once its
// cancel was asked, and never when a far Mac or a machine may have gone on with it, or the far Mac failed by itself; `interrupted` when it threw
// because the engine ended; `failed` otherwise, with its code. An act that halts ended by its cancel only when it says
// so: one that failed past the point where it can be undone reads `failed`. A cancel asked of a work that then
// returned changes nothing: what was made reads `done`. A failure keeps its words beside its code, as the engine tells
// them, its subject after them, then its cause.
export function endedAs(one: Operation, end: End, ended: number): Operation {
    if (end.kind === 'returned') {
        return { ...one, ended, state: 'done', steps: stepsEnded(one.steps, 'done') };
    }
    const steps = stepsEnded(one.steps, 'failed');
    if (end.by === 'engine' || from(end.error).mode.code === interrupted.code) {
        return { ...one, ended, state: 'interrupted', steps };
    }
    const failure = from(end.error);
    const { code } = failure.mode;
    const halted = end.halts !== true || cancels(code);
    if (one.state === 'cancelling' && halted && !beyond(end.error)) {
        return { ...one, ended, state: 'cancelled', steps };
    }
    return { ...one, ended, failure: code, said: sentence(failure), state: 'failed', steps };
}

// invariant: a step begun ends the one that ran before it, done, and runs until the next begins or its operation ends.
export function withStep(one: Operation, name: string): Operation {
    return { ...one, steps: [...stepsEnded(one.steps, 'done'), { name, state: 'running' }] };
}

// value: an operation whose running step shows a person what is handed, none when no step runs or its cancel is asked.
export function showing(one: Operation, shown: Shown): Operation | undefined {
    if (one.state === 'cancelling') {
        return undefined;
    }
    const at = one.steps.findLastIndex((step) => step.state === 'running');
    const step = one.steps[at];
    return step && { ...one, steps: one.steps.with(at, { ...step, shown }) };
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
