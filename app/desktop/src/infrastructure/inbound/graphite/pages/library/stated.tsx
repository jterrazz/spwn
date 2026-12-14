import { Dot } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Read } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/rules.ts';

// value: the rows held in place of a part of the Library its source has not answered yet.
const BONES = ['first', 'second', 'third'] as const;

// invariant: a read is drawn as its source answered it: bones until its first answer, never the empty state; the
// engine's sentence in place with a red dot when it was never read; and its last value kept at reduced opacity under
// the time the engine read it.
export function Stated<T>({
    children,
    label,
    now,
    read,
}: {
    readonly children: (value: T) => ReactNode;
    readonly label: string;
    readonly now: number;
    readonly read: Read<T>;
}): ReactNode {
    switch (read.kind) {
        case 'waiting': {
            return (
                <div aria-busy="true" aria-label={label} className="sx" role="status">
                    {BONES.map((bone) => (
                        <div className="row" key={bone} />
                    ))}
                </div>
            );
        }
        case 'unread': {
            return <Unread said={read.said} />;
        }
        default: {
            const stamp = stampOf(read, now);
            return stamp === undefined ? (
                children(read.value)
            ) : (
                <div className="asof">
                    <span className="mono t3">{stamp}</span>
                    <div className="asv">{children(read.value)}</div>
                </div>
            );
        }
    }
}

function Unread({ said }: { readonly said: string }): ReactElement {
    return (
        <div className="row" role="status">
            <Dot tone="bad" />
            <span className="tx">
                <b>{said}</b>
            </span>
        </div>
    );
}
