import type { ReactElement, ReactNode } from 'react';

import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { Unread } from '../../parts/unread.tsx';
import { useRead } from '../../shell/context.tsx';
import { Unserved } from './here.tsx';

// invariant: what an extension exposes is drawn from its own read, in the read's state: bones while it has not
// invariant: answered, the engine's sentence when it could not be read, its empty state when no call serves it, and
// invariant: otherwise its value, under the instant it was read when it is kept, and over it once it is no longer
// invariant: fresh, so that nothing open closes. No state draws a figure of another. A value its page `asked` for again
// invariant: stays in its place while it is read, and is told so.
export function Exposed<T>({
    asked = 0,
    children,
    follow,
    unserved,
}: {
    readonly asked?: number;
    readonly children: (value: T, again: boolean) => ReactNode;
    readonly follow: Follow<Served<T>>;
    readonly unserved: string;
}): ReactElement {
    const read = useRead(follow, asked);
    const now = useNow();
    const aged = agedOf(read, now);
    if (read.kind === 'waiting') {
        return <div aria-busy="true" className="bones" />;
    }
    if (read.kind === 'unread') {
        return <Unread read={read} said={read.said} />;
    }
    if (isUnserved(read.value)) {
        return <Unserved sentence={unserved} />;
    }
    const again = asked > 0 && read.kept;
    const stamp = again ? undefined : stampOf(read, now);
    const drawn = children(read.value, again);
    return stamp === undefined ? (
        <>
            {drawn}
            {again || aged === undefined ? null : <p className="mono t3 aged">{aged}</p>}
        </>
    ) : (
        <div className="asof">
            <span className="mono t3">{stamp}</span>
            <div className="asv">{drawn}</div>
        </div>
    );
}

// value: a figure no call measures, drawn as a dash.
export const DASH = '—';
