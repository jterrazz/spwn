import { someUndone } from '@spwn/core/kernel/call/undone';
import { exit, held } from '@spwn/core/kernel/failure/failure';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from, unexpected } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import { closed } from '../gateway/engine.ts';
import type { Answer } from '../gateway/engine.ts';
import type { Message, Output, Refusal } from '../gateway/output.ts';

// value: the status of a command interrupted, as `messages.yaml` lists it.
export const interrupted = 130;

// value: what refused a step, none when it ended well.
export async function attempted(step: () => Promise<void>): Promise<unknown> {
    let refused: unknown;
    try {
        await step();
    } catch (error) {
        refused = error;
    }
    return refused;
}

// value: a failure as the command line tells it: its subject and its cause screened, a cause that is a declared
// failure told as a refusal of its own, and the status of its type.
function refusalOf(failure: FailureError): Refusal {
    const cause = failure.unwrap();
    const told = {
        cause: cause === undefined ? '' : failure.said(),
        code: failure.mode.code,
        exit: exit(failure.mode.type),
        repair: failure.repair,
        subject: kept(failure.subject),
        type: failure.mode.type,
        when: failure.mode.when,
    };
    return cause === undefined || from(cause).mode.code === unexpected.code
        ? told
        : { ...told, because: refusalOf(from(cause)) };
}

// invariant: an answer that leaves machines not done is told with the refusal its command ends with, in one go.
export function answered(out: Output, answer: Answer): void {
    out.answer(answer, answer.undone === undefined ? undefined : refusalOf(answer.undone));
}

// invariant: a command refused tells why through its one output, and exits with the status of the type of the failure.
// Machines not done were told with their answer, so only the status is left.
export function refuse(out: Output, error: unknown): number {
    const refusal = refusalOf(from(error));
    if (refusal.code !== someUndone.code) {
        out.refuse(refusal);
    }
    return refusal.exit;
}

// invariant: a sentence the command line says by itself is told as a refusal of its own id, which is its code and its
// type, and exits with its status; `type` names another type when the sentence has one.
export function say(out: Output, message: Message | undefined, type = '', cause = ''): number {
    const said = message ?? { exit: 1, id: '', says: '' };
    out.refuse({
        cause: kept(cause),
        code: said.id,
        exit: said.exit,
        repair: said.repair ?? '',
        subject: '',
        type: type === '' ? said.id : type,
        when: said.says,
    });
    return said.exit;
}

// invariant: a command its person left says what was refused after they left, a declared refusal alone: how the call
// they cancelled ended. A question they left is not one, nor an engine that no longer answers.
export function left(out: Output, late: unknown): number {
    if (late !== undefined && late !== closed && held(late) !== undefined) {
        refuse(out, late);
    }
    return interrupted;
}
