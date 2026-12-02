import { fittedOf } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/fitted.ts';
import { recordingFor } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/recordings.ts';
import {
    replayTransport,
    stagedReplay,
} from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/replay.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import type { Work } from '../../../application/gateway/work.ts';
import { following } from './following.ts';

/**
 * The engine of a recording, played back with no engine running: what a proof asks in place of the real one.
 * `fit` is the verdict its engine opens with, `engine-older` or `app-older`; anything else fits. Each engine below
 * begins its work in the `work` the proof holds.
 */
export async function replayedEngine(recording: string, work: Work, fit?: string): Promise<Engine> {
    const played = await recordingFor(recording);
    return following(
        replayTransport(played, undefined, { fit: fittedOf(fit ?? null), gestureFrame: 0 }),
        work,
    );
}

/** The engine of a recording that answers its hello and never opens its state: one that gives no verdict. */
export async function unjudgedEngine(recording: string, work: Work): Promise<Engine> {
    const played = await recordingFor(recording);
    return following(
        replayTransport(played, undefined, { gestureFrame: 0, unread: 'engine.state' }),
        work,
    );
}

/** The engine of a recording that fits and runs, and has not read its machines yet. */
export async function unlistedEngine(recording: string, work: Work): Promise<Engine> {
    const played = await recordingFor(recording);
    return following(
        replayTransport(played, undefined, { gestureFrame: 0, unread: 'machines.list' }),
        work,
    );
}

/** The engine of a recording that fits and runs, and has not read what it says of this Mac yet. */
export async function unsummedEngine(recording: string, work: Work): Promise<Engine> {
    const played = await recordingFor(recording);
    return following(
        replayTransport(played, undefined, { gestureFrame: 0, unread: 'overview.read' }),
        work,
    );
}

/** The engine of a recording that fits and runs, then stops answering `after` ms later, at the place given. */
export async function droppedEngine(
    recording: string,
    { after, at }: { readonly after: number; readonly at: string },
    work: Work,
): Promise<Engine> {
    const played = await recordingFor(recording);
    const stage = stagedReplay(played, undefined, { gestureFrame: 0 });
    setTimeout(() => {
        stage.show({ kind: 'absent', reason: 'connection refused', retryIn: 1000, socket: at });
        stage.drop();
    }, after);
    return following(stage.transport, work);
}

/** An engine that answers at the place given and refuses the hello, in the words given. */
export function refusingEngine(at: string, said: string, work: Work): Engine {
    return following(
        replayTransport(
            { exchanges: [], station: '', world: 'none' },
            { hello: undefined, kind: 'open', refused: { message: said }, socket: at },
        ),
        work,
    );
}

/** An engine nobody answers for, at the place given: what the desktop meets when no engine runs. */
export function unansweredEngine(at: string, work: Work): Engine {
    return following(
        replayTransport(
            { exchanges: [], station: '', world: 'none' },
            { kind: 'absent', reason: 'connection refused', retryIn: 1000, socket: at },
        ),
        work,
    );
}
