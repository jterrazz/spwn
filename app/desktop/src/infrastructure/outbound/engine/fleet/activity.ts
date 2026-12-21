import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Metric, Series, Span } from '../../../../application/fleet/model.ts';
import type { Follow, Read, Served } from '../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../application/fleet/read.ts';
import type { Timer } from '../watched.ts';

type Charts = Readonly<Record<Metric, Series>>;
type Reading = Read<Served<Charts>>;
type Listener = (read: Reading) => void;

// invariant: one activity.show per place and span while charts are visible. Never overlap two samples.
function shared(
    timer: Timer,
    read: Follow<Served<Charts>>,
    empty: () => void,
): Follow<Served<Charts>> {
    const listeners = new Set<Listener>();
    let last: Reading = { kind: 'waiting' };
    let stop: (() => void) | undefined;
    let cancel: (() => void) | undefined;
    function update(): void {
        stop?.();
        stop = read((next) => {
            if (next.kind === 'waiting' && last.kind === 'read') {
                return;
            }
            last = next;
            for (const listener of listeners) {
                listener(next);
            }
            if (next.kind === 'read' && !isUnserved(next.value)) {
                cancel = timer.after(60_000, update);
            }
        });
    }
    return (heard) => {
        listeners.add(heard);
        if (listeners.size === 1) {
            update();
        } else {
            heard(last);
        }
        return () => {
            listeners.delete(heard);
            if (listeners.size === 0) {
                stop?.();
                cancel?.();
                empty();
            }
        };
    };
}

export function usageOf(
    timer: Timer,
    read: (machine: string, span: Span) => Follow<Served<Charts>>,
): Fleet['usage'] {
    const active = new Map<string, Follow<Served<Charts>>>();
    return (machine, metric, span) => (heard) => {
        const key = JSON.stringify([machine, span]);
        const follow =
            active.get(key) ??
            shared(timer, read(machine, span), () => {
                active.delete(key);
            });
        active.set(key, follow);
        return follow((row) => {
            if (row.kind === 'read') {
                heard({ ...row, value: isUnserved(row.value) ? row.value : row.value[metric] });
            } else {
                heard(row);
            }
        });
    };
}
