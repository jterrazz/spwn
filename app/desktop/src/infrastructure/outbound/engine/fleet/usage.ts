import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { bounded } from '../deadline.ts';
import { shared } from '../visible.ts';
import { heardOnce, NEXT_BREAK } from '../watched.ts';
import type { Link, Told } from '../watched.ts';
import { answered, heardAt, unreadOf } from './asked.ts';
import { seriesOf } from './exposed.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';

const minute = 60_000;

function samples(link: Link, input: Readonly<Record<string, string>>): Follow<unknown> {
    return (heard) => {
        let cancel: (() => void) | undefined;
        let wait: (() => void) | undefined;
        let retry = NEXT_BREAK;
        const read = (): void => {
            cancel = bounded<Told>(
                link.timer,
                (answer) =>
                    heardOnce(link.transport, { call: 'activity.show', input, word: {} }, answer),
                tell,
                { report: heard, resumeAfter: minute },
            );
        };
        function tell(told: Told): void {
            const absent = told.kind === 'absent';
            wait = link.timer.after(absent ? retry : minute, read);
            retry = absent ? Math.min(minute, retry * 2) : NEXT_BREAK;
            heard(
                told.kind === 'answer'
                    ? { kind: 'read', at: heardAt(link), kept: false, value: told.answer }
                    : { kind: 'unread', said: unreadOf(told, 'an activity') },
            );
        }
        read();
        return () => {
            wait?.();
            cancel?.();
        };
    };
}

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
            feed = shared(samples(link, input), link.visibility, () => {
                feeds.delete(key);
            });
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
