import type { Engine } from '../../../application/gateway/engine.ts';
import { DELETE, FETCH } from './images.ts';

function told(open: ReadonlySet<() => void>): void {
    for (const again of open) {
        again();
    }
}

/**
 * The acts of the engine framed by Images: a Fetch has the open pages Images read the images again the moment the
 * engine acks its operation, so the image is drawn as the engine says it while its progress is drawn from the feed, and
 * once more when it ended; a Delete has them read again once it ended. New machine is the engine's alone, which fetches
 * an absent image itself as a step of the make (LONG-ACTIONS section 3.3, "Shared fetch"). Every other call is the
 * engine's.
 */
export function fetching(engine: Engine, open: ReadonlySet<() => void>): Pick<Engine, 'act'> {
    return {
        act: async (call, begun) => {
            if (call.call !== FETCH && call.call !== DELETE) {
                return await engine.act(call, begun);
            }
            const outcome = await engine.act(call, (operation) => {
                begun?.(operation);
                told(open);
            });
            told(open);
            return outcome;
        },
    };
}
