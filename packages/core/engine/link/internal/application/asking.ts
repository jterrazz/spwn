import { readAnswer } from '../../../../kernel/channel/channel.ts';
import { background, stopOf, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refused, stopped, unanswered, unbegun } from '../../contract/link.ts';
import { UnansweredError } from './gateway/transport.ts';
import { decoder, send } from './peer.ts';
import type { Held } from './peer.ts';
import { endsBy, own, stopFrame } from './stopping.ts';

// value: how long a call told to stop is waited for, in milliseconds, before the link says it does not know.
export const patience = 10_000;

// value: a call as it is asked: its name, its input written, and how long it is waited for once told to stop.
export type Call = { readonly input: string; readonly name: string; readonly patience: number };

// value: why a call that left has no answer: the line was cut, unless one of these is why this Mac cut it.
type Why = 'late' | 'line' | 'untold';

// value: one call on its way: what a stop did to it, and whether the far Mac said it ends by the stop.
type Way = { told: Promise<boolean> | undefined; why: Why };

function unknown(
    way: Way,
    asked: { readonly call: Call; readonly far: string },
    error: unknown,
): Error {
    const { call, far } = asked;
    const where = `${call.name} on ${far}`;
    if (!(error instanceof UnansweredError)) {
        return refused.because(where, error);
    }
    if (way.why === 'untold') {
        return unanswered.of(
            `${where}: the Spwn of ${far} does not know how to stop a call, so it was not told`,
        );
    }
    if (way.why === 'late') {
        const seconds = String(call.patience / 1000);
        return unanswered.of(
            `${where}: ${far} was asked to stop it, and did not say within ${seconds} seconds that it ended`,
        );
    }
    return unanswered.because(where, error);
}

function refusalOf(raw: Uint8Array): string | undefined {
    try {
        return readAnswer(decoder.decode(raw)).failure?.says;
    } catch {
        return undefined;
    }
}

// value: what the far Mac said of a stop, none once the wait for it is over, which closes the line.
async function within(told: Promise<boolean>, kept: Context): Promise<boolean | undefined> {
    const over = Promise.withResolvers<undefined>();
    const end = (): void => {
        over.resolve(undefined);
    };
    kept.signal.addEventListener('abort', end, { once: true });
    if (kept.signal.aborted) {
        end();
    }
    try {
        return await Promise.race([told, over.promise]);
    } finally {
        kept.signal.removeEventListener('abort', end);
    }
}

// value: tells the far Mac to stop the call of that count, and answers whether it said the call ends by it.
async function telling(context: Context, holding: Held, count: number): Promise<boolean> {
    try {
        const raw = await holding.transport.stop?.(context, stopFrame(holding, count));
        return raw !== undefined && endsBy(raw);
    } catch {
        return false;
    }
}

// invariant: a stop and a cut line are two things. A stop is told to the far Mac on the link that carries the call, and
// the call is still waited for: it answers what the call answered when it finished all the same or failed by itself,
// `link.stopped` when it ended by the stop, and `link.unanswered` when the far Mac cannot be told or does not say in time
// what became of the call or of the stop. A context that ends
// closes the link and tells nothing, as a line that is cut; one that ends once a stop was asked no longer does.
async function carried(context: Context, holding: Held, call: Call): Promise<Uint8Array> {
    const far = holding.device.name;
    const [kept, cut] = withCancel({ ...background(), values: context.values });
    const way: Way = { told: undefined, why: 'line' };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ended = (): void => {
        if (way.told === undefined) {
            cut();
        }
    };
    const halt = (): void => {
        if (holding.transport.stop === undefined || !holding.verdict.on(own)) {
            way.why = 'untold';
            cut();
            return;
        }
        way.told = telling(kept, holding, holding.count);
        timer = setTimeout(() => {
            way.why = 'late';
            cut();
        }, call.patience);
    };
    const stop = stopOf(context);
    context.signal.addEventListener('abort', ended, { once: true });
    stop?.addEventListener('abort', halt, { once: true });
    if (context.signal.aborted) {
        cut();
    }
    let raw: Uint8Array;
    let stops: boolean | undefined = false;
    try {
        raw = await send(kept, holding, call.name, call.input);
        stops = way.told === undefined ? false : await within(way.told, kept);
    } catch (error) {
        throw unknown(way, { call, far }, error);
    } finally {
        clearTimeout(timer);
        context.signal.removeEventListener('abort', ended);
        stop?.removeEventListener('abort', halt);
    }
    const says = stops === false ? undefined : refusalOf(raw);
    if (says === undefined) {
        return raw;
    }
    throw stops === true
        ? stopped.of(`${call.name} on ${far}: ${says}`)
        : unanswered.of(
              `${call.name} on ${far}: ${far} did not say what became of the stop, and the call ended there with ${says}`,
          );
}

// invariant: calls leave one at a time, each counted when its turn comes, so a stop is counted after the call it stops
// and before the next. One stopped while it waited its turn never leaves.
export async function asking(context: Context, holding: Held, call: Call): Promise<Uint8Array> {
    const before = holding.turn;
    const done = Promise.withResolvers<undefined>();
    holding.turn = done.promise;
    await before;
    try {
        if (stopOf(context)?.aborted === true) {
            throw unbegun.of(`${call.name} on ${holding.device.name}`);
        }
        return await carried(context, holding, call);
    } finally {
        done.resolve(undefined);
    }
}
