import { sealed } from '../../../../app/desktop/src/infrastructure/outbound/engine/deadline.ts';
import { engineFleet } from '../../../../app/desktop/src/infrastructure/outbound/engine/fleet/fleet.ts';
import type { Place } from '../../../../app/engine/specs/whole/__setup__/homes.ts';
import { socketOf, timer } from './socket.ts';

const ignore = (): void => undefined;

// value: the app's window on the page of machines, its real reads on the engine's socket outside the app: whether it
// is shown, the lists it read, and its close. Each call it makes is written down.
export function windowOf(place: Place, calls: string[]) {
    const transport = socketOf(place, calls);
    const listeners = new Set<(shown: boolean) => void>();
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
    const fleet = engineFleet({ timer, transport: sealed(transport), visibility });
    const stops = [transport('engine.notices', {}, ignore), fleet.engine(ignore)];
    const documents = [0, 0, 0];
    const charts = { opened: false };
    for (let i = 0; i < 3; i += 1) {
        stops.push(
            fleet.devices((read) => {
                if (read.kind === 'read' && !read.kept) {
                    documents[i] = (documents[i] ?? 0) + 1;
                    if (!charts.opened) {
                        charts.opened = true;
                        stops.push(
                            fleet.usage('dev', 'cpu', '1h')(ignore),
                            fleet.usage('dev', 'memory', '1h')(ignore),
                        );
                    }
                }
            }),
            fleet.operations(ignore),
        );
    }
    return {
        close: () => {
            for (const stop of stops) {
                stop();
            }
        },
        listed: () => [...documents],
        show: (value: boolean) => {
            visible = value;
            for (const listener of listeners) {
                listener(value);
            }
        },
    };
}
