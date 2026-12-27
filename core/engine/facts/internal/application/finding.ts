import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { counting } from '../../../../kernel/confirmation/counting.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Fact, Found, Time } from './fact.ts';

// value: how long a read is given, in milliseconds, a little less than the call that asked it.
const bound = 29_000;

// invariant: a read ends within its bound and with the engine, and one that a part of it said unfinished is a failure.
// With `part`, only what those acts may have changed of the last answer is asked again.
export async function finding(
    life: Context,
    time: Time,
    { handler, partly, raw }: Pick<Fact, 'handler' | 'partly' | 'raw'>,
    part?: readonly string[],
): Promise<Found> {
    const [counted, why, unfinished, cut] = counting(time.look.within(life));
    const [context, cancel] = withCancel(counted);
    const { promise: late, reject } = Promise.withResolvers<never>();
    const drop = time.after(bound, () => {
        const said = why(handler.meta().name, bound);
        reject(time.late(said));
    });
    try {
        const asked =
            part === undefined || partly === undefined
                ? handler.invoke(context, raw)
                : partly(context, raw, part);
        const answer = await Promise.race([asked, late]);
        const short = unfinished();
        return short === undefined ? { answer, cut: cut() } : { cut: cut(), failure: from(short) };
    } catch (error) {
        return { cut: cut(), failure: from(unfinished() ?? error) };
    } finally {
        drop();
        cancel();
    }
}
