import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import { answered, askedOnce } from './asked.ts';
import { seriesOf } from './exposed.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';

// invariant: CPU and memory project the same retained history. A different span or machine needs its own answer.
export function usageOf(link: Link, known: Known): Fleet['usage'] {
    const feeds = new Map<string, Follow<unknown>>();
    return (place, metric, span) => (heard) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered(link, UNSERVED)(heard);
        }
        const key = JSON.stringify([place, span]);
        let feed = feeds.get(key);
        if (feed === undefined) {
            const input =
                placed.machine === undefined ? { span } : { machine: placed.machine, span };
            feed = shared(
                askedOnce(link, {
                    call: 'activity.show',
                    input,
                    what: 'an activity',
                    every: 60_000,
                    read: (answer) => answer,
                }),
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
            const value = seriesOf(read.value, metric);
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
