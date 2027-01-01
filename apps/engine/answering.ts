import { brick, field } from '@spwn/core/kernel/call/call';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import type { Acts } from './ended.ts';
import { writeFor } from './quiet.ts';
import { closedOn } from './serve.ts';
import type { Logged } from './serve.ts';
import { counting, Spent } from './spent.ts';

// value: what a call is about, said in its line: the machine it acts on when it takes one, else its first argument,
// a file of a project as it was typed, screened, on one line and no longer than `aboutBytes`; none when its input names neither.
const aboutBytes = 64;

function about(meta: Meta, raw: string, typed: (word: string) => string): string {
    const named = meta.inputs.find((one) => one.on) ?? meta.inputs.find((one) => one.argument);
    if (named === undefined) {
        return '';
    }
    let read = '';
    try {
        read = field(raw, named.name);
    } catch {
        return '';
    }
    const said = read.replaceAll(/\S+/gu, (word) => typed(word));
    return kept(said).replaceAll(/\s+/gu, ' ').slice(0, aboutBytes);
}

// invariant: a call is one line of the log, written once it ended, whether it read or acted: its name, what it ended on
// (`answered`, or `refused:` with its code alone, never its input), what it is about, the machine that asked when one
// did, how long it lasted in milliseconds, and the slowest program it ran, by its first two words and its milliseconds,
// when it ran any.
export function logging(handler: Handler, logged: Logged & Pick<Acts, 'typed'>): Handler {
    return {
        invoke: async (context, input, each) => {
            const meta = handler.meta();
            const caller = calledBy(context);
            const spent = new Spent();
            const began = logged.now();
            const told = (ended: string): void => {
                const target = about(meta, input, logged.typed ?? String);
                const child =
                    spent.slowest === undefined
                        ? ''
                        : `, slowest child ${spent.slowest.argv} ${String(spent.slowest.ms)} ms`;
                writeFor(caller, logged, {
                    about: brick(meta),
                    says: `${meta.name} ${ended}${caller === undefined ? '' : ` for ${caller.id}`}${target === '' ? '' : ` on ${target}`} in ${String(logged.now() - began)} ms${child}`,
                });
            };
            try {
                const answer = await handler.invoke(counting(context, spent), input, each);
                told('answered');
                return answer;
            } catch (error) {
                told(`refused: ${kept(from(error).mode.code)}`);
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

// invariant: a watch and a follow answer in a context that ends when the engine ends, so they never hold it open.
export function watched(handler: Handler, watching: Context): Handler {
    return {
        invoke: async (context, input, each) => {
            const [asking, stop] = withCancel(context);
            const unwatch = closedOn(watching, stop);
            try {
                return await handler.invoke(asking, input, each);
            } finally {
                unwatch();
                stop();
            }
        },
        meta: () => handler.meta(),
    };
}
