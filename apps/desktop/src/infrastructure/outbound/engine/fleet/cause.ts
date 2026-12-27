import type { Cause } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import type { Store } from '../store.ts';
import { everyOf, listOf, numberOf, textOf } from './asked.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';

const KINDS = new Set(['not-known', 'not-overloaded', 'programs', 'unexplained']);

function programOf(value: unknown): Cause['programs'][number] | undefined {
    const [name, share] = [textOf(value, 'name'), numberOf(value, 'share')];
    return name === undefined || share === undefined ? undefined : { name, share };
}

/** What `activity.cause` answers (packages/extensions/machines/activity/contract/activity.ts, `Cause`), or none when it cannot be read. */
export function causeOf(answer: unknown): Cause | undefined {
    const kind = textOf(answer, 'cause');
    if (kind === undefined || !KINDS.has(kind)) {
        return undefined;
    }
    const programs = kind === 'programs' ? everyOf(listOf(answer, 'programs'), programOf) : [];
    const [over, why] = [numberOf(answer, 'over'), textOf(answer, 'why')];
    return programs === undefined
        ? undefined
        : {
              programs,
              ...(over === undefined ? {} : { over }),
              ...(kind === 'not-known' ? { unknown: true } : {}),
              ...(why === undefined ? {} : { why }),
          };
}

// invariant: watched only while it is looked at: naming the programs costs the machine a reading.
export function causeRead(store: Store, known: Known): (place: string) => Follow<Cause> {
    return (place) => (heard, again) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            heard({ kind: 'unread', said: `${place} is not a machine of this Mac` });
            return () => undefined;
        }
        return store.follow({
            loose: true,
            call: 'activity.cause',
            input: placed.machine === undefined ? {} : { machine: placed.machine },
            read: causeOf,
            what: 'why it is overloaded',
        })(heard, again);
    };
}
