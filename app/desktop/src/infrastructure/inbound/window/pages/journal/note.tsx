import type { ReactElement } from 'react';

import type { Read } from '../../../../../application/fleet/read.ts';
import { hm } from '../../../../../application/fleet/said.ts';
import { AsOf } from '../../parts/asof.tsx';

// invariant: a read that never answered says the engine's own sentence, and a kept read says when it was read: a page
// invariant: never draws the last value as if it were fresh.
export function ReadNote({ read }: { readonly read: Read<unknown> }): null | ReactElement {
    if (read.kind === 'unread') {
        return <p className="t2">{read.said}</p>;
    }
    if (read.kind === 'read' && read.kept) {
        return <AsOf at={hm(read.at)}>Last read</AsOf>;
    }
    return null;
}
