import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Follow, Read } from '../../../../application/fleet/read.ts';

// invariant: only a read is retried. Retire the old subscription before asking again.
export function useRetry<T>(follow: Follow<T>): [Read<T>, null | ReactElement] {
    const [attempt, again] = useState(0);
    const [read, setRead] = useState<Read<T>>({ kind: 'waiting' });
    const [slow, delay] = useState(false);
    useEffect(() => {
        let live = true;
        setRead({ kind: 'waiting' });
        delay(false);
        const timer = setTimeout(() => {
            delay(true);
        }, 4000);
        const deadline = setTimeout(() => {
            live = false;
            stop();
            setRead({ kind: 'unread', said: 'No response.' });
        }, 30_000);
        const stop = follow((next) => {
            if (!live) {
                return;
            }
            if (next.kind !== 'waiting') {
                clearTimeout(timer);
                clearTimeout(deadline);
                delay(false);
            }
            setRead(next);
        });
        return () => {
            if (!live) {
                return;
            }
            live = false;
            clearTimeout(timer);
            clearTimeout(deadline);
            stop();
        };
    }, [follow, attempt]);
    return [
        read,
        slow ? (
            <div className="row waiting" role="status">
                {read.kind === 'waiting' ? 'This is taking longer than usual.' : 'No response.'}
                <button
                    className="btn sm"
                    onClick={() => {
                        again((n) => n + 1);
                    }}
                    type="button"
                >
                    Try again
                </button>
            </div>
        ) : null,
    ];
}

export function Bones(): ReactElement {
    return (
        <div aria-busy="true" aria-label="Reading devices" className="skeleton" role="status">
            <div className="bones" />
            <div className="bones" />
            <div className="bones" />
        </div>
    );
}
