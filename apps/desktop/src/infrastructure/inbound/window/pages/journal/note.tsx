import type { ReactElement } from 'react';

import type { Read } from '../../../../../application/fleet/read.ts';
import { Worded } from '../../parts/worded.tsx';

// invariant: a read that never answered says the engine's own sentence. A kept one is dated under the title.
export function ReadNote({ read }: { readonly read: Read<unknown> }): null | ReactElement {
    return read.kind === 'unread' ? (
        <p className="t2">
            <Worded said={read.said} />
        </p>
    ) : null;
}
