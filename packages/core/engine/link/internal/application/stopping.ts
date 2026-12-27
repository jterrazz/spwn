import { marshal } from '../../../../kernel/call/json.ts';
import { Answer, Frame, readAnswer } from '../../../../kernel/channel/channel.ts';
import type { Description } from '../../../../kernel/channel/channel.ts';
import { fieldsOf, parsed, whole } from '../../../../kernel/channel/strict.ts';
import { withStop } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { describe, wire } from '../../../../kernel/schema/schema.ts';
import { decoder, encoder } from './peer.ts';
import type { Held } from './peer.ts';
import type { Session } from './session.ts';

// value: the channel of the link's own words, and the one it holds: the frame that asks the far Mac to stop a call.
export const own = 'link';
export const stopping = 'link.stop';

const stop = wire.document('Stop', { count: wire.number() });
const standing = wire.document('Standing', { running: wire.bool(), stopping: wire.bool() });

// invariant: whether the other build knows how to stop is read from this channel's mark, as any channel's: a build that
// has no such channel, or describes it otherwise, is never sent the word, and every other call of it passes. The mark
// of the link itself does not move, so an older build is not refused.
export const described: Description = {
    calls: [
        {
            answers: describe(standing),
            confirms: false,
            fails: [],
            name: stopping,
            reads: describe(stop),
            watches: false,
        },
    ],
    channel: own,
    guard: false,
    needs: [],
};

// value: a call as the door runs it: the context that carries its stop, and what lets go of it once it ended.
export type Running = { readonly context: Context; readonly ended: () => void };

export function running(context: Context, session: Session, count: number): Running {
    const [stoppable, halt] = withStop(context);
    session.running.set(count, halt);
    return {
        context: stoppable,
        ended: () => {
            session.running.delete(count);
        },
    };
}

// invariant: a stop reaches the calls of the session it came on and no other, so no other device's and none of an
// earlier hello. It answers whether the call was running when it came, and whether it ends by the stop: one that ended,
// one never asked and one asked after are not running, and a second stop of one that still runs changes nothing.
export function stoppedOn(session: Session, input: string): Uint8Array {
    const count = whole(fieldsOf(parsed(input), ['count'], 'stop').get('count'), 'count', false);
    const halt = session.running.get(count);
    const document = marshal({ running: halt !== undefined, stopping: halt?.() === true });
    return encoder.encode(new Answer({ document }).written());
}

// value: the frame that asks the far Mac to stop the call of that count, counted as any other.
export function stopFrame(holding: Held, count: number): Uint8Array {
    holding.count += 1;
    const frame = new Frame({
        call: stopping,
        challenge: holding.challenge,
        count: holding.count,
        input: marshal({ count }),
    });
    return encoder.encode(frame.written());
}

// value: whether the far Mac said the call was running when the stop came and ends by it: an answer that says less is no.
export function endsBy(raw: Uint8Array): boolean {
    try {
        const { document, failure } = readAnswer(decoder.decode(raw));
        const said = fieldsOf(parsed(document), ['running', 'stopping'], 'standing');
        return (
            failure === undefined &&
            said.get('running')?.raw === 'true' &&
            said.get('stopping')?.raw === 'true'
        );
    } catch {
        return false;
    }
}
