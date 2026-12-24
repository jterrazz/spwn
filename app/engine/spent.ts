import { UnstartedError } from '@spwn/core/engine/system/contract';
import type { Runner } from '@spwn/core/engine/system/contract';
import { value, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { kept } from '@spwn/core/kernel/secret/screen';
import { basename } from 'node:path';

// value: what one call spent in the programs it ran: the slowest of them, by its first two words and the milliseconds
// it lasted, none while the call ran none.
export class Spent {
    slowest: undefined | { readonly argv: string; readonly ms: number };

    note(argv: string, ms: number): void {
        if (this.slowest === undefined || ms > this.slowest.ms) {
            this.slowest = { argv, ms };
        }
    }
}

const spending = Symbol('engine.spent');

// value: the context a call answers in, which every program run in it tells its time to `spent`.
export function counting(context: Context, spent: Spent): Context {
    return withValue(context, spending, spent);
}

// invariant: a program run in a context a call counts in tells the call, once it ended, how long it lasted, however it
// ended, and costs the call one reading of the clock either side and no process, no file and no wait; a program run in
// any other context is run as it is, and one never started is told to none. What a program says is never read: its first word and its second, the second
// screened, are all the log may name of it.
export function timing(programs: Runner, now: () => number): Runner {
    return {
        run: async (context, command) => {
            const spent = value(context, spending);
            if (!(spent instanceof Spent)) {
                return await programs.run(context, command);
            }
            const began = now();
            const told = (): void => {
                const second = command.args?.[0];
                spent.note(
                    second === undefined
                        ? basename(command.program)
                        : `${basename(command.program)} ${kept(second)}`,
                    now() - began,
                );
            };
            try {
                const ran = await programs.run(context, command);
                told();
                return ran;
            } catch (error) {
                if (!(error instanceof UnstartedError)) {
                    told();
                }
                throw error;
            }
        },
        signalled: async (leader, signal) => {
            await programs.signalled?.(leader, signal);
        },
    };
}
