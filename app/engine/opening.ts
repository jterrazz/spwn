import type { Core } from '@spwn/core/engine/engine';
import { FailureError } from '@spwn/core/kernel/failure/failure';

// value: what the process that holds the engine is handed of the engine composed: its ssh agent, the calls it answers,
// the hand every act that ended is told through, and the opening of its memory.
export function handed(core: Core): Pick<Core, 'agent' | 'calls' | 'ended' | 'remember'> {
    return { agent: core.agent, calls: core.calls, ended: core.ended, remember: core.remember };
}

// invariant: a program that cannot be composed refuses the start as a declared failure, `memory.unshaped` first, told
// as every other refusal of the start is; anything else is no refusal of the program and is thrown on.
export function composedOr<Core>(compose: () => Core): Core | FailureError {
    try {
        return compose();
    } catch (error) {
        if (error instanceof FailureError) {
            return error;
        }
        throw error;
    }
}

// value: a refusal of the start as the engine tells it on its stream of errors: what happened, its subject, then its
// repair, with no trace of the code.
export function told(refused: FailureError): string {
    const { mode, subject } = refused;
    return `${mode.when}: ${subject}\n  repair: ${mode.repair}\n`;
}
