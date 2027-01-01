import type { Handler } from '../../../../kernel/call/call.ts';
import { callingAs } from '../../../../kernel/call/caller.ts';
import type { Caller } from '../../../../kernel/call/caller.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Fleet } from '../../__setup__/machines.ts';

export const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };

export const lab = { creation: 'lab@20261130T000000Z', id: 'lab' };

// value: how a machine asks a call, as the engine answers it: the gate outermost, in a context that says who asks. It
// reads the answer or the words of the refusal, and the Mac's log keeps what it was not told,
// each line charged to the creation that caused it.
export function asking(on: Fleet, caller = dev, log: string[] = [], charged: string[] = []) {
    const tell = (_meta: unknown, says: string, { creation }: Caller): void => {
        log.push(says);
        charged.push(creation);
    };
    const through = async (
        handler: Handler,
        input: object,
        each?: (document: unknown) => void,
        context: Context = background(),
    ): Promise<string> => {
        try {
            const asked = callingAs(context, caller);
            const gate = on.core.gated(handler, tell);
            return JSON.stringify(await gate.invoke(asked, JSON.stringify(input), each)) ?? '';
        } catch (error) {
            const failure = held(error);
            return failure === undefined
                ? String(error)
                : [failure.message, failure.mode.when, failure.repair].join(': ');
        }
    };
    const named = (name: string): Handler => {
        const found = on.calls.find((one) => one.meta().name === name);
        if (found === undefined) {
            throw new Error(`no call is named ${name}`);
        }
        return found;
    };
    return {
        calls: async (name: string, input: object = {}, context?: Context) =>
            await through(named(name), input, undefined, context),
        named,
        through,
    };
}
