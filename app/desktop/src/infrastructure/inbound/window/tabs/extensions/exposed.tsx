import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Follow, Read, Served } from '../../../../../application/fleet/read.ts';
import { isElsewhere, isUnserved } from '../../../../../application/fleet/read.ts';
import { asOf } from '../../../../../application/fleet/said.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { Unread } from '../../parts/unread.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { Unserved } from './here.tsx';

// value: how far apart the clock of the engine and of the window may be for an answer still to be this tab's own.
const SAME = 1000;

// value: how old what is drawn is, once that is worth saying: at once for an answer of before the tab, when it is `dated`.
function useAge(read: Read<unknown>, dated: boolean): string | undefined {
    const now = useNow();
    const { clock } = usePage();
    const [opened] = useState(clock);
    return dated && read.kind === 'read' && read.at < opened - SAME
        ? asOf(read.at, now, 'block')
        : agedOf(read, now);
}

// invariant: what an extension exposes is drawn from its own read, in the read's state: bones while it has not
// invariant: answered, the engine's sentence when it could not be read, its empty state when no call serves it, and
// invariant: otherwise its value, over the instant it was read once it is kept or no longer fresh, so that nothing
// invariant: open closes. No state draws a figure of another. A value its page `asked` for again
// invariant: stays in its place while it is read, and is told so.
export function Exposed<T>({
    asked = 0,
    children,
    dated = false,
    follow,
    unserved,
}: {
    readonly asked?: number;
    // value: whether an answer read before the tab opened says so at once, not only once it is old.
    readonly dated?: boolean;
    readonly children: (value: T, again: boolean) => ReactNode;
    readonly follow: Follow<Served<T>>;
    readonly unserved: string;
}): ReactElement {
    const read = useRead(follow, asked);
    const aged = useAge(read, dated);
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
