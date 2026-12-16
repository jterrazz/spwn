import { notMade } from '../../../../engine/system/contract/errors.ts';
import type { GuestRun, RootPort } from '../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: the port of root in a guest as a proof stands it: each admin step is its program and words behind the word
// `as-root`, over the guest's own run; a guest Spwn did not make is refused.
export function sudoer(name: string, spwns: boolean, run: GuestRun): RootPort {
    return {
        authorize: async () => {
            if (!spwns) {
                throw notMade.of(name);
            }
            return await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async (context: Context, command) =>
                    await run(context, ['as-root', command.program, ...(command.args ?? [])]),
            });
        },
    };
}
