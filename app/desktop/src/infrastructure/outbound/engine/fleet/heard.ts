import type { Progress, Ran } from '../../../../application/fleet/gateway.ts';
import { operationOf as readOperation } from '../operation.ts';
import type { Asking } from './asking.ts';
import { operationOf } from './documents.ts';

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

// invariant: an act the engine left unanswered, as one that is killed does, is named, with what became of it: the
// program of a sign-in hangs on the engine that started it, and on its time.
export function cutOf({ call }: Asking, { label }: Heard): Ran {
    const doing =
        label === undefined ? '' : ` while ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    const next =
        call === 'accounts.sign-in'
            ? 'The sign-in ends on the machine too, in 15 minutes at most: do not use its code, sign in again.'
            : 'Check what was done before you try again.';
    return { kind: 'refused', said: `The engine stopped${doing}. ${next}` };
}
