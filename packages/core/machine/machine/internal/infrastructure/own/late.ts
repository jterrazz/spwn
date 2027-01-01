import type { Ran } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { paused } from '../../../../../kernel/confirmation/paused.ts';
import { FailureError, held } from '../../../../../kernel/failure/failure.ts';
import { full, halted, missing } from '../../../../hypervisor/contract/modes.ts';
import { carries, is, joined, words } from './said.ts';
import type { At } from './said.ts';

// value: how long a guest that booted is given to answer, and the first and the longest wait between two asks, in
// milliseconds.
export const boot = 120_000;
export const firstWait = 250;
export const longest = 5000;

// value: a guest that did not finish starting within its boot. It says nothing of whether the guest is locked down. A
// failure on its way keeps its cause behind `unwrap`.
export class LateError extends Error {
    override readonly name = 'LateError';

    static in(error: unknown): LateError | undefined {
        for (
            let at: unknown = error;
            at instanceof Error;
            at = at instanceof FailureError ? at.unwrap() : at.cause
        ) {
            if (at instanceof LateError) {
                return at;
            }
        }
        return undefined;
    }
}

// invariant: a step a starting guest cannot answer yet is asked again, each wait twice the one before, until its boot
// is spent, and is then `LateError`. No ask is given more than what the boot has left. Any other failure ends it at once.
export async function awaited<T>(
    context: Context,
    given: { readonly deadline: number; readonly early: (error: unknown) => boolean },
    ask: (context: Context) => Promise<T>,
): Promise<T> {
    const { deadline, early } = given;
    for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
        const spent = AbortSignal.timeout(Math.max(deadline - Date.now(), 1));
        const asked = { ...context, signal: AbortSignal.any([context.signal, spent]) };
        let why: unknown;
        try {
            return await ask(asked);
        } catch (error) {
            if (context.signal.aborted || (!spent.aborted && !early(error))) {
                throw error;
            }
            why = error;
        }
        const left = deadline - Date.now();
        if (left <= 0) {
            throw new LateError(`it did not finish starting: ${words(why)}`, { cause: why });
        }
        if (!(await paused(context, Math.min(wait, left)))) {
            throw joined(why, context.signal.reason);
        }
    }
}

// value: whether a guest that was booted runs no more: it ended, is gone, or macOS refused it beside the two it runs.
export function over(error: unknown): boolean {
    return [full, halted, missing].some((mode) => is(error, mode));
}

// value: a command of a guest whose agent does not answer yet: the hypervisor's own failure, but not the word that the
// guest ended or is gone.
export async function carried(run: () => Promise<Ran>, unanswering: Error): Promise<Ran> {
    try {
        return await run();
    } catch (error) {
        const code = held(error)?.mode.code ?? '';
        if (over(error) || (code !== '' && !code.startsWith('hypervisor.'))) {
            throw error;
        }
        throw joined(unanswering, error);
    }
}

// value: how long a starting guest is given to answer one ask, in milliseconds, and what an ask it left unanswered is.
const oneAsk = 10_000;
const asleep = new Error('its agent answers no command yet');

// invariant: a guest nothing has asked yet is handed to its first question only once its agent answered, and has its
// whole boot to do it: an ask left unanswered is stopped and made again until that boot is spent, and is then
// `LateError`. A cancel, or the word that the guest ended or is gone, ends it at once.
export async function awake(
    context: Context,
    host: { readonly boot: number },
    { name, opened }: At,
): Promise<void> {
    const deadline = Date.now() + (host.boot === 0 ? boot : host.boot);
    await awaited(context, { deadline, early: (why) => carries(why, asleep) }, async (asked) => {
        const { exit } = await carried(
            async () => ({
                errors: '',
                ...(await opened.exec(asked, name, ['true'], { within: oneAsk })),
            }),
            asleep,
        );
        if (exit !== 0) {
            throw asleep;
        }
    });
}
