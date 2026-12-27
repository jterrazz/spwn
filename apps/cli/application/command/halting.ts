import type { Meta } from '@spwn/core/kernel/call/call';
import { haltingOn } from '@spwn/core/kernel/command/halting';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Message } from '../gateway/output.ts';
import { about } from './going.ts';
import { interrupted, say } from './refused.ts';
import { asData } from './run.ts';
import type { Run } from './run.ts';

async function second(gone: Context): Promise<undefined> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const left = (): void => {
        resolve(undefined);
    };
    if (gone.signal.aborted) {
        left();
    }
    gone.signal.addEventListener('abort', left, { once: true });
    await promise;
    return undefined;
}

// invariant: a person who interrupts an act that halts waits for what became of it, and is told so when it ended before
// their cancel reached it; a program reads that in the answer itself. Interrupted once more, by `gone`, the command
// ends at once: it says that the end was asked and not told yet, since an older engine may not hear it, and nothing when
// no cancel was sent.
export async function halting(
    run: Run,
    asked: { readonly context: Context; readonly gone: Context; readonly typed: readonly string[] },
): Promise<number> {
    const { data, drawn, ending, tooLate } = run.composed;
    const { context, gone, typed } = asked;
    const heard: { ended?: Meta; sent?: Meta } = {};
    const hearing = haltingOn(context, (meta, ended) => {
        heard[ended ? 'ended' : 'sent'] = meta;
    });
    const out = typed.includes(asData) ? data : drawn;
    const told = (message: Message | undefined, meta: Meta | undefined): void => {
        if (message !== undefined && meta !== undefined) {
            say(out, about(message, typed, meta), 'interrupted');
        }
    };
    const exit = await Promise.race([run.do(hearing, typed), second(gone)]);
    if (exit === undefined) {
        told(heard.sent && ending?.(heard.sent), heard.sent);
        return interrupted;
    }
    if (out === drawn) {
        told(tooLate, heard.ended);
    }
    return exit;
}
