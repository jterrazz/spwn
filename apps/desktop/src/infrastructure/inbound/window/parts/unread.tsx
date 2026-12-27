import { Dot } from '@spwn/components/graphite';
import { createContext, useContext, useEffect } from 'react';
import type { ReactElement } from 'react';

import { isOlder } from '../../../../application/fleet/read.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { Older } from './older.tsx';
import { Worded } from './worded.tsx';

// value: the calls whose failure a part of the page says itself, until what it returns gives the call back.
export const Owning = createContext<(call: string) => () => void>(() => () => undefined);

// invariant: a part that says its own failure holds the one button that reads it again: the page's line stays silent
// invariant: about that call while the part is drawn.
export function Again({ read }: { readonly read: Read<unknown> }): null | ReactElement {
    const own = useContext(Owning);
    const failed = read.kind === 'unread' && read.retry !== undefined ? read : undefined;
    const call = failed?.call;
    useEffect(() => (call === undefined ? undefined : own(call)), [own, call]);
    return failed === undefined ? null : (
        <button className="btn sm" onClick={failed.retry} type="button">
            Read again
        </button>
    );
}

// invariant: a read the engine could not answer says the engine's own sentence in place, beside a red dot.
export function Unread({
    read,
    said,
}: {
    readonly read?: Read<unknown>;
    readonly said: string;
}): ReactElement {
    if (read !== undefined && isOlder(read)) {
        return <Older />;
    }
    return (
        <div className="row" role="status">
            <Dot tone="bad" />
            <span className="tx">
                <b>
                    <Worded said={said} />
                </b>
            </span>
            {read === undefined ? null : <Again read={read} />}
        </div>
    );
}
