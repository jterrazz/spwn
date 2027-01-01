import type { Core as Composed } from '@spwn/core/engine/engine';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { write } from './serve.ts';
import type { Log } from './serve.ts';

// value: what the process is handed of the engine composed: its agent, calls, `ended`, what its parts set right as it
// opens and let go as it ends, and memory.
export function handed(
    core: Composed,
): Pick<
    Composed,
    | 'agent'
    | 'beats'
    | 'calls'
    | 'doors'
    | 'end'
    | 'ended'
    | 'gated'
    | 'open'
    | 'remember'
    | 'unwritten'
> {
    return {
        agent: core.agent,
        beats: core.beats,
        calls: core.calls,
        doors: core.doors,
        end: core.end,
        ended: core.ended,
        gated: core.gated,
        open: core.open,
        remember: core.remember,
        unwritten: core.unwritten,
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
// the engine serves on.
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

// invariant: once the engine took its last call, what its parts let go is waited for within the grace and no longer,
// while its memory is still open; parts that did not let go in time are one line of the log, and the engine ends on.
export async function letGo(
    end: ((context: Context) => Promise<void>) | undefined,
    context: Context,
    logged: { readonly bound: Bound; readonly log: Log; readonly now: () => number },
): Promise<void> {
    if (end === undefined) {
        return;
    }
    const ended = await within(
        end(context).catch(() => undefined),
        logged.bound,
    );
    if (!ended) {
        write(logged.log, logged.now(), {
            about: 'engine',
            says: `the parts did not let go within ${String(logged.bound.grace)} ms`,
        });
    }
}

// invariant: a start its memory refused is one line of the log, with its repair, so the log of a closed Spwn says why.
export function loggedRefusal(
    refused: FailureError,
    logged: { readonly log: Log | undefined; readonly now: () => number },
): void {
    if (logged.log !== undefined) {
        write(logged.log, logged.now(), {
            about: 'engine',
            says: `refused to open: ${sentence(refused)}; to repair it: ${refused.mode.repair}`,
        });
    }
}

function sentence(refused: FailureError): string {
    return [refused.mode.when, about(refused)].filter((one) => one !== '').join(': ');
}

// invariant: the subject of a refusal, and why when something else caused it and the subject does not say it, with no
// trace of a code: the one text the stream of errors and the mark of the lock both tell, since the window matches the
// mark to what it read by it.
export function about(refused: FailureError): string {
    const cause = refused.unwrap();
    const why = cause instanceof FailureError ? sentence(cause) : refused.said();
    const held = refused.subject.includes(why) ? '' : why;
    return [refused.subject, held].filter((one) => one !== '').join(': ');
}

// value: a refusal of the start as the engine tells it on its stream of errors: its sentence, then its repair.
export function told(refused: FailureError): string {
    return `${sentence(refused)}\n  repair: ${refused.mode.repair}\n`;
}
