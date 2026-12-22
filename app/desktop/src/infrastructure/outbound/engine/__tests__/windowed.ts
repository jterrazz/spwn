import { clock, holding } from '../fleet/__tests__/bench.ts';
import { engineFleet } from '../fleet/fleet.ts';
import { actsOf } from '../watched.ts';

// value: a window that a proof shows and hides, on an engine that answers only what the proof tells.
export function windowed() {
    const engine = holding();
    const timer = clock();
    const listeners = new Set<(visible: boolean) => void>();
    let visible = true;
    const visibility = {
        current: () => visible,
        listen: (listener: (value: boolean) => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
    const show = (value: boolean): void => {
        visible = value;
        for (const listener of listeners) {
            listener(value);
        }
    };
    const acts = actsOf();
    const fleet = engineFleet({ acts, timer, transport: engine.transport, visibility });
    return { acts, engine, fleet, show, timer };
}
