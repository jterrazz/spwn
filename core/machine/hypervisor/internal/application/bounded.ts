import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import type { Ran } from '../../contract/hypervisor.ts';
import { cut, silent } from '../../contract/modes.ts';
import type { Technology } from './gateway/technology.ts';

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
        passed.addEventListener('abort', () => {
            resolve(!context.signal.aborted);
        });
        context.signal.addEventListener('abort', () => {
            resolve(false);
        });
    });
}

// invariant: a command given no time runs as long as its context. A command given a time runs in a context that ends with its caller's or at that time, which stops it and
// kills what it started. A command still running at half its time has the guest's agent asked one `true` beside it,
// given the other half, so the verdict is in by its time: a command stopped by its time is never the command's own
// answer, `hypervisor.cut` when that `true` answered and `hypervisor.silent` when it did not. A command that ended in
// its time, or whose caller ended it first, answers as its run said, and the `true` not yet asked is not.
export async function bounded(
    context: Context,
    technology: Pick<Technology, 'exec'>,
    run: {
        readonly command: readonly string[];
        readonly input?: undefined | Value;
        readonly name: string;
        readonly within?: number | undefined;
    },
): Promise<Ran> {
    const { command, input, name, within } = run;
    if (within === undefined) {
        return await technology.exec(context, name, command, input);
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
