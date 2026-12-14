import type { ReactElement, ReactNode } from 'react';

import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/rules.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { Unread, Unserved } from './here.tsx';

// invariant: what an extension exposes is drawn from its own read, in the read's state: bones while it has not
// invariant: answered, the engine's sentence when it could not be read, its empty state when no call serves it, and
// invariant: otherwise its value, under the instant it was read when it is kept. No state draws a figure of another.
export function Exposed<T>({
    children,
    follow,
    unserved,
}: {
    readonly children: (value: T) => ReactNode;
    readonly follow: Follow<Served<T>>;
    readonly unserved: string;
}): ReactElement {
    const { clock } = usePage();
    const read = useRead(follow);
    if (read.kind === 'waiting') {
        return <div aria-busy="true" className="bones" />;
    }
    if (read.kind === 'unread') {
        return <Unread said={read.said} />;
    }
    if (isUnserved(read.value)) {
        return <Unserved sentence={unserved} />;
    }
    const stamp = stampOf(read, clock());
    const drawn = children(read.value);
    return stamp === undefined ? (
        <>{drawn}</>
    ) : (
        <div className="asof">
            <span className="mono t3">{stamp}</span>
            <div className="asv">{drawn}</div>
        </div>
    );
}

// value: a figure no call measures, drawn as a dash.
export const DASH = '—';
