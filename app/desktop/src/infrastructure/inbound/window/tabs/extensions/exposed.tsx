import type { ReactElement, ReactNode } from 'react';

import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { isElsewhere, isUnserved } from '../../../../../application/fleet/read.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { Unread } from '../../parts/unread.tsx';
import { useRead } from '../../shell/context.tsx';
import { Unserved } from './here.tsx';

// invariant: what an extension exposes is drawn from its own read, in the read's state: bones while it has not
// invariant: answered, the engine's sentence when it could not be read, its empty state when no call serves it, and
// invariant: otherwise its value, over the instant it was read once it is kept or no longer fresh, so that nothing
// invariant: open closes. No state draws a figure of another. A value its page `asked` for again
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
    if (read.kind === 'unread' && isElsewhere(read)) {
        return <Unserved sentence={read.said} />;
    }
    if (read.kind === 'unread') {
        return <Unread read={read} said={read.said} />;
    }
    if (isUnserved(read.value)) {
        return <Unserved sentence={unserved} />;
    }
    const again = asked > 0 && read.kept;
    // invariant: the age comes and goes under what is drawn, so that nothing moves when the engine ends or comes back.
    return (
        <>
            {children(read.value, again)}
            {again || aged === undefined ? null : <p className="mono t3 aged">{aged}</p>}
        </>
    );
}

// value: a figure no call measures, drawn as a dash.
export const DASH = '—';
