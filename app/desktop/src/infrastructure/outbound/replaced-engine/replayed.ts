import { fittedOf } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/fitted.ts';
import { recordingFor } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/recordings.ts';
import { replayTransport } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-replay/replay.ts';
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

/** An engine nobody answers for, at the place given: what the desktop meets when no engine runs. */
export function unansweredEngine(at: string): Engine {
    return following(
        replayTransport(
            { exchanges: [], station: '', world: 'none' },
            { kind: 'absent', reason: 'connection refused', retryIn: 1000, socket: at },
        ),
    );
}
