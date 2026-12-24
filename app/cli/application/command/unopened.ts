import type { Context } from '@spwn/core/kernel/confirmation/context';
import { kept } from '@spwn/core/kernel/secret/screen';

import type { Output } from '../gateway/output.ts';
import { say } from './refused.ts';
import type { Run } from './run.ts';

// invariant: with no engine to answer, a command says Spwn is not open; when the last start of the engine was refused,
// it says so with that refusal, and the repair is the refusal's own, never to open it again as it stands.
export async function unopened(run: Run, context: Context, out: Output): Promise<number> {
    const { notOpen } = run.composed;
    const last = await run.composed.refusedLast?.(context);
    return last === undefined || notOpen === undefined
        ? say(out, notOpen)
        : say(out, { ...notOpen, repair: last.repair }, '', `${last.leads}: ${last.says}`);
}

// value: what `open` says after it asked the app to start, of a last start that was refused: the refusal, screened, and
// its repair, each on its own line; empty when it was not.
export async function refusedBefore(run: Run, context: Context): Promise<string> {
    const last = await run.composed.refusedLast?.(context);
    return last === undefined
        ? ''
        : `${last.leads}: ${kept(last.says)}\n  repair: ${last.repair}\n`;
}
