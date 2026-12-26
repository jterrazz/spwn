import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Store } from '../store.ts';
import type { Link } from '../watched.ts';
import { answered, heardAt } from './asked.ts';
import { placedOf, powerOf } from './placed.ts';
import type { Known } from './placed.ts';
import { seriesOf } from './series.ts';

// invariant: a stopped machine has nothing to measure: its activity is watched from the moment it runs, and no more once
// invariant: it stopped.
function whileOn<T>(
    link: Link,
    devices: Fleet['devices'],
    isStopped: () => boolean,
    follow: Follow<Served<T>>,
): Follow<Served<T>> {
    return (heard, again) => {
        let stop: (() => void) | undefined;
        let isSaid = false;
        const off = devices(() => {
            if (!isStopped()) {
                isSaid = false;
                stop ??= follow(heard, again);
            } else if (!isSaid) {
                isSaid = true;
                stop?.();
                stop = undefined;
                heard({ at: heardAt(link), kept: false, kind: 'read', value: UNSERVED });
            }
        });
        return () => {
            off();
            stop?.();
        };
    };
}

// invariant: CPU and memory project the same retained history, one fact of the store by its machine and its span.
export function usageOf(
    { link, store }: { readonly link: Link; readonly store: Store },
    known: Known,
    devices: Fleet['devices'],
): Fleet['usage'] {
    return (place, metric, span) => (heard, again) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered(link, UNSERVED)(heard);
        }
        const { machine } = placed;
        const follow = store.follow({
            call: 'activity.show',
            input: machine === undefined ? { span } : { machine, span },
            read: (answer) => seriesOf(answer, metric),
            what: 'an activity',
        });
        return machine === undefined
            ? follow(heard, again)
            : whileOn(
                  link,
                  devices,
                  () => powerOf(known, machine) === 'stopped',
                  follow,
              )(heard, again);
    };
}
