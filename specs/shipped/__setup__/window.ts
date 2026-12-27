import { sealed } from '../../../apps/desktop/src/infrastructure/outbound/engine/deadline.ts';
import { engineFleet } from '../../../apps/desktop/src/infrastructure/outbound/engine/fleet/fleet.ts';
import type { Place } from '../../../apps/engine/specs/whole/__setup__/homes.ts';
import { socketOf, timer } from './socket.ts';

const ignore = (): void => undefined;

// value: a page the window is on: that of machines with one that runs, or the one of this computer itself.
export type Page = 'machines' | 'this-computer';

// value: the reads of the page of this computer beside the lists every page follows, as its first tab asks them.
function computer(fleet: ReturnType<typeof engineFleet>, id: string): (() => void)[] {
    return [
        fleet.accounts(id)(ignore),
        fleet.awake(id)(ignore),
        fleet.network(id)(ignore),
        fleet.usage(id, 'cpu', '1h')(ignore),
        fleet.usage(id, 'memory', '1h')(ignore),
        fleet.device(ignore),
        fleet.extensions(ignore),
        fleet.health(ignore),
        fleet.journal(ignore),
        fleet.library(ignore),
        fleet.needs(ignore),
    ];
}

// value: the app's window on a page, its real reads on the engine's socket outside the app: whether it is shown, the
// lists it read, and its close. Each call it makes is written down.
export function windowOf(place: Place, calls: string[], page: Page = 'machines') {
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
                    const here = read.value.find((one) => one.local);
                    if (!charts.opened) {
                        charts.opened = true;
                        stops.push(
                            ...(page === 'this-computer'
                                ? computer(fleet, here?.id ?? '')
                                : [
                                      fleet.usage('dev', 'cpu', '1h')(ignore),
                                      fleet.usage('dev', 'memory', '1h')(ignore),
                                  ]),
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
