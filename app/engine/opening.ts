import type { Core as Composed } from '@spwn/core/engine/engine';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';

import { write } from './serve.ts';
import type { Log } from './serve.ts';

// value: what the process is handed of the engine composed: its agent, calls, `ended`, and memory.
export function handed(
    core: Composed,
): Pick<Composed, 'agent' | 'calls' | 'ended' | 'open' | 'remember'> {
    return {
        agent: core.agent,
        calls: core.calls,
        ended: core.ended,
        open: core.open,
        remember: core.remember,
    };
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

// invariant: the engine says it opened, with its pid; then what the parts set right on This Mac, the owner's ssh files
// first, runs once the memory is open and before the first call is served; what it refuses is written in the log, and
// the engine serves on (Go `engine.go:199`).
export async function setRight(
    open: ((context: Context) => Promise<void>) | undefined,
    context: Context,
    logged: { readonly log: Log; readonly now: () => number; readonly pid: number },
): Promise<void> {
    write(logged.log, logged.now(), { about: 'engine', says: `opened, pid ${String(logged.pid)}` });
    if (open === undefined) {
        return;
    }
    try {
        await open(context);
    } catch (error) {
        write(logged.log, logged.now(), {
            about: 'engine',
            says: error instanceof Error ? error.message : String(error),
        });
    }
}

// value: a refusal of the start as the engine tells it on its stream of errors: what happened, its subject, then its
// repair, with no trace of the code.
export function told(refused: FailureError): string {
    const { mode, subject } = refused;
    return `${mode.when}: ${subject}\n  repair: ${mode.repair}\n`;
}
