import type { Progress, Ran } from '../../../../application/fleet/gateway.ts';
import { operationOf as readOperation } from '../operation.ts';
import { why } from '../unread.ts';
import type { Failure, Told } from '../watched.ts';
import type { Asking } from './asking.ts';
import { operationOf } from './documents.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

function claimed(raw: unknown, call: string): ReturnType<typeof operationOf> | undefined {
    const operation = readOperation(raw);
    if (
        operation?.call !== call ||
        operation.target.kind !== 'machine' ||
        operation.id === '' ||
        operation.target.name === ''
    ) {
        return undefined;
    }
    const shown = operation.steps.find((step) => step.shown !== undefined)?.shown;
    return { ...operationOf(operation), ...(shown === undefined ? {} : { shown }) };
}

// value: what the engine was last heard doing for an act, in its words, as `Signing in on dev`.
export type Heard = { label?: string };

export const claims =
    (asking: Asking, index: number, heard: Heard, progress?: Progress) => (raw: unknown) => {
        const operation = claimed(raw, asking.call);
        if (operation) {
            heard.label = operation.label;
            progress?.(operation, index);
        }
    };

const CANCELLED = new Map([
    [refusals.cancelled, 'Cancelled, and what it had begun was taken back'],
    [refusals.cancelledQueued, 'Cancelled before it began'],
    [refusals.cancelledMidway, 'Cancelled'],
    [refusals.signInCancelled, 'Sign-in cancelled'],
]);

// value: the end of an act the person who asked cancelled, which is no failure.
export function cancelledOf({ code }: Failure): Extract<Ran, { kind: 'refused' }> | undefined {
    const said = CANCELLED.get(code);
    return said === undefined ? undefined : { cancelled: true, kind: 'refused', said };
}

// invariant: an act the engine left unanswered, as one that is killed does, is named, with what became of it: the
// program of a sign-in hangs on the engine that started it, and on its time. Nothing says that one is over, cancelled
// or not, once its engine closed over it or no longer answers.
export function cutOf(
    { call, target }: Asking,
    { label }: Heard,
    told: Exclude<Told, { kind: 'answer' }>,
): Extract<Ran, { kind: 'refused' }> | undefined {
    const signs = call === 'accounts.sign-in';
    const cut =
        told.kind === 'failure'
            ? signs && told.failure.code === refusals.closedOver
            : told.kind === 'lost' && told.cut === true;
    if (!cut) {
        return signs && told.kind === 'lost'
            ? { kind: 'refused', lasting: true, said: why(told, 'an answer') }
            : undefined;
    }
    const doing =
        label === undefined ? '' : ` while ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    const next = signs
        ? `The sign-in ends on ${target === 'This Mac' ? 'this Mac' : 'the machine'} too, in 15 minutes at most: do not use its code, sign in again.`
        : 'Check what was done before you try again.';
    const said = `The engine stopped${doing}. ${next}`;
    return { kind: 'refused', ...(signs ? { lasting: true as const } : {}), said };
}
