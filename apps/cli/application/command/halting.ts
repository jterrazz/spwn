import type { Meta } from '@spwn/core/kernel/call/call';
import { haltingOn } from '@spwn/core/kernel/command/halting';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Message, Output } from '../gateway/output.ts';
import type { Composed } from './composed.ts';
import { about } from './going.ts';
import { interrupted, say } from './refused.ts';

// invariant: a person who interrupts an act that halts waits for what became of it, and is told so when it ended before
// their cancel reached it; a program reads that in the answer itself. Interrupted once more, by `gone`, the command
// ends at once: it says that the end was asked and not told yet, since an older engine may not hear it, and nothing when
// no cancel was sent.
export async function halting(
    { drawn, ending, tooLate }: Pick<Composed, 'drawn' | 'ending' | 'tooLate'>,
    asked: {
        readonly context: Context;
        readonly gone: Context;
        readonly typed: readonly string[];
        readonly out: Output;
    },
    execute: (context: Context) => Promise<number>,
): Promise<number> {
    const { context, gone, typed, out } = asked;
    const heard: { ended?: Meta; sent?: Meta } = {};
    const hearing = haltingOn(context, (meta, ended) => {
        heard[ended ? 'ended' : 'sent'] = meta;
    });
    const told = (message: Message | undefined, meta: Meta | undefined): void => {
        if (message !== undefined && meta !== undefined) {
            say(out, about(message, typed, meta), 'interrupted');
        }
    };
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const leave = (): void => {
        resolve(undefined);
    };
    if (gone.signal.aborted) {
        leave();
    } else {
        gone.signal.addEventListener('abort', leave, { once: true });
    }
    try {
        const exit = await Promise.race([execute(hearing), promise]);
        if (exit === undefined) {
            told(heard.sent && ending?.(heard.sent), heard.sent);
            return interrupted;
        }
        if (out === drawn) {
            told(tooLate, heard.ended);
        }
        return exit;
    } finally {
        gone.signal.removeEventListener('abort', leave);
    }
}
