import { fittedOf } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/fitted.ts';
import { recordingFor } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/recordings.ts';
import {
    replayTransport,
    stagedReplay,
} from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/replay.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { following } from './following.ts';

/**
 * The engine of a recorded world, played back with no engine running: what a proof asks in place of the real one.
 * `fit` is the verdict its engine opens with, `engine-older` or `app-older`; anything else fits.
 */
export async function replayedEngine(world: string, fit?: string): Promise<Engine> {
    const recording = await recordingFor(world);
    return following(
        replayTransport(recording, undefined, { fit: fittedOf(fit ?? null), gestureFrame: 0 }),
    );
}

/** The engine of a recorded world that answers its hello and never opens its state: one that gives no verdict. */
export async function unjudgedEngine(world: string): Promise<Engine> {
    const recording = await recordingFor(world);
    return following(
        replayTransport(recording, undefined, { gestureFrame: 0, unread: 'engine.state' }),
    );
}

/** The engine of a recorded world that fits and runs, and has not read its machines yet. */
export async function unlistedEngine(world: string): Promise<Engine> {
    const recording = await recordingFor(world);
    return following(
        replayTransport(recording, undefined, { gestureFrame: 0, unread: 'machines.list' }),
    );
}

/** The engine of a recorded world that fits and runs, and has not read what it says of this Mac yet. */
export async function unsummedEngine(world: string): Promise<Engine> {
    const recording = await recordingFor(world);
    return following(
        replayTransport(recording, undefined, { gestureFrame: 0, unread: 'overview.read' }),
    );
}

/** The engine of a recorded world that fits and runs, then stops answering `after` ms later, at the place given. */
export async function droppedEngine(world: string, at: string, after: number): Promise<Engine> {
    const recording = await recordingFor(world);
    const stage = stagedReplay(recording, undefined, { gestureFrame: 0 });
    setTimeout(() => {
        stage.show({ kind: 'absent', reason: 'connection refused', retryIn: 1000, socket: at });
        stage.drop();
    }, after);
    return following(stage.transport);
}

/** An engine that answers at the place given and refuses the hello, in the words given. */
export function refusingEngine(at: string, said: string): Engine {
    return following(
        replayTransport(
            { exchanges: [], station: '', world: 'none' },
            { hello: undefined, kind: 'open', refused: { message: said }, socket: at },
        ),
    );
}

/** An engine nobody answers for, at the place given: what the desktop meets when no engine runs. */
export function unansweredEngine(at: string): Engine {
    return following(
        replayTransport(
            { exchanges: [], station: '', world: 'none' },
            { kind: 'absent', reason: 'connection refused', retryIn: 1000, socket: at },
        ),
    );
}
