import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import type { Ran } from '../../contract/hypervisor.ts';
import { cut, silent } from '../../contract/modes.ts';
import type { Technology } from './gateway/technology.ts';

// value: a command in a guest: its words, what it is handed, and the time it is given, none for one that lasts.
type Run = {
    readonly command: readonly string[];
    readonly input?: undefined | Value;
    readonly name: string;
    readonly within?: number | undefined;
};

// value: a run in a guest given a time: the context it runs in, which ends with its caller's or once that time passed,
// and whether that time passed.
function timed(
    context: Context,
    within: number,
): { readonly asked: Context; readonly spent: AbortSignal } {
    const spent = AbortSignal.timeout(within);
    return {
        asked: { signal: AbortSignal.any([context.signal, spent]), values: context.values },
        spent,
    };
}

// value: whether the guest's agent answers one `true` within the time handed.
async function answers(
    context: Context,
    technology: Pick<Technology, 'exec'>,
    name: string,
    within: number,
): Promise<boolean> {
    const { asked, spent } = timed(context, within);
    try {
        const ran = await technology.exec(asked, name, ['true']);
        return !spent.aborted && ran.exit === 0;
    } catch {
        return false;
    }
}

// value: whether the time passed, false once the context ended first.
async function after(context: Context, ms: number): Promise<boolean> {
    const passed = AbortSignal.timeout(ms);
    if (context.signal.aborted) {
        return false;
    }
    return await new Promise((resolve) => {
        const ended = (): void => {
            passed.removeEventListener('abort', ended);
            context.signal.removeEventListener('abort', ended);
            resolve(!context.signal.aborted);
        };
        passed.addEventListener('abort', ended);
        context.signal.addEventListener('abort', ended);
    });
}

// value: how a guest is asked whether it lives beside a command given no time: how often and how long its agent is
// asked one `true`, in milliseconds, and how many in a row may go unanswered.
export type Asking = { readonly every: number; readonly most: number; readonly within: number };

const usual: Asking = { every: 30_000, most: 3, within: 30_000 };

// invariant: a command given no time runs as long as its guest's agent answers, whatever the command says or does not
// say. An agent that left every `true` of a row unanswered is gone, and the command with it: a wait on it would hold
// whoever asked for good. One answer starts the row anew, and a `true` that fails at once is given its whole time, so
// the row lasts what its refusal says.
async function living(
    context: Context,
    technology: Pick<Technology, 'exec'>,
    run: Run,
    { every, most, within }: Asking,
): Promise<Ran> {
    const { command, input, name } = run;
    const [asked, end] = withCancel(context);
    const [beside, ended] = withCancel(context);
    let missed = 0;
    const lost = (async (): Promise<undefined> => {
        while (missed < most && (await after(beside, every))) {
            const spent = after(beside, within);
            const answered = await answers(beside, technology, name, within);
            if (!answered) {
                await spent;
            }
            missed = answered ? 0 : missed + 1;
        }
        return undefined;
    })();
    const gone = (): boolean => missed >= most && !context.signal.aborted;
    const running = technology.exec(asked, name, command, input);
    try {
        const first = await Promise.race([running, lost]);
        if (first !== undefined || !gone()) {
            return first ?? (await running);
        }
    } finally {
        ended();
    }
    end();
    await Promise.allSettled([running]);
    const seconds = String((most * (every + within)) / 1000);
    throw silent.of(
        `${name}: its agent answered nothing for ${seconds} s while ${command[0] ?? ''} ran, which may be half done`,
    );
}

// invariant: a command given no time runs as long as its context and its guest. A command given a time runs in a context that ends with its caller's or at that time, which stops it and
// kills what it started. A command still running at half its time has the guest's agent asked one `true` beside it,
// given the other half, so the verdict is in by its time: a command stopped by its time is never the command's own
// answer, `hypervisor.cut` when that `true` answered and `hypervisor.silent` when it did not. A command that ended in
// its time, or whose caller ended it first, answers as its run said, and the `true` not yet asked is not.
export async function bounded(
    context: Context,
    technology: Pick<Technology, 'exec'>,
    run: Run,
    asking = usual,
): Promise<Ran> {
    const { command, input, name, within } = run;
    if (within === undefined) {
        return await living(context, technology, run, asking);
    }
    const { asked, spent } = timed(context, within);
    const [beside, ended] = withCancel(context);
    const half = within / 2;
    const answered = (async (): Promise<boolean> =>
        (await after(beside, half)) && (await answers(beside, technology, name, half)))();
    try {
        const ran = await technology.exec(asked, name, command, input);
        if (!spent.aborted || context.signal.aborted) {
            return ran;
        }
    } catch (error) {
        if (!spent.aborted || context.signal.aborted) {
            throw error;
        }
    } finally {
        if (!spent.aborted || context.signal.aborted) {
            ended();
        }
    }
    const verdict = await answered;
    ended();
    const seconds = String(within / 1000);
    if (verdict) {
        throw cut.of(`${name}: ${command[0] ?? ''} ran past its ${seconds} s`);
    }
    throw silent.of(`${name}: its agent answered no command in ${seconds} s`);
}
