import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { isUnserved, UNSERVED } from '../../../../application/fleet/read.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import { answered, askedOnce, heardAt } from './asked.ts';
import { placedOf, powerOf } from './placed.ts';
import type { Known } from './placed.ts';
import { seriesOf } from './series.ts';

// invariant: a stopped machine has nothing to measure, and each asking has the engine list the machines: its activity is
// invariant: asked from the moment it runs, and no more once it stopped.
function whileOn(
    link: Link,
    devices: Fleet['devices'],
    isStopped: () => boolean,
    follow: Follow<unknown>,
): Follow<unknown> {
    return (heard) => {
        let stop: (() => void) | undefined;
        let isSaid = false;
        const off = devices(() => {
            if (!isStopped()) {
                isSaid = false;
                stop ??= follow(heard);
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

// invariant: CPU and memory project the same retained history. A different span or machine needs its own answer.
export function usageOf(link: Link, known: Known, devices: Fleet['devices']): Fleet['usage'] {
    const feeds = new Map<string, Follow<unknown>>();
    return (place, metric, span) => (heard) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered(link, UNSERVED)(heard);
        }
        const key = JSON.stringify([place, span]);
        let feed = feeds.get(key);
        if (feed === undefined) {
            const { machine } = placed;
            const asked = askedOnce(link, {
                call: 'activity.show',
                input: machine === undefined ? { span } : { machine, span },
                what: 'an activity',
                every: 60_000,
                read: (answer) => answer,
            });
            const isStopped = () => machine !== undefined && powerOf(known, machine) === 'stopped';
            feed = shared(
                machine === undefined ? asked : whileOn(link, devices, isStopped, asked),
                undefined,
                () => {
                    feeds.delete(key);
                },
            );
            feeds.set(key, feed);
        }
        return feed((read) => {
            if (read.kind !== 'read') {
                heard(read);
                return;
            }
            const value = isUnserved(read.value) ? UNSERVED : seriesOf(read.value, metric);
            heard(
                value === undefined
                    ? {
                          kind: 'unread',
                          said: 'the engine answered an activity this desktop cannot read',
                      }
                    : { ...read, value },
            );
        });
    };
}
