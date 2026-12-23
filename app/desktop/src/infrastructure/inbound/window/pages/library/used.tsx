import type { ReactElement } from 'react';

import type { Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';

// invariant: machines that could not be read are said so, never as none.
export function UsedBy({ image }: { readonly image: Image }): ReactElement {
    const used = servedOf(image.usedBy);
    return used === undefined ? (
        <td data-unread>
            <span className="t3">Could not be read</span>
        </td>
    ) : (
        <td data-none={used.length === 0 || undefined}>
            {used.length === 0 ? <span className="t3">None</span> : used.join(', ')}
        </td>
    );
}
