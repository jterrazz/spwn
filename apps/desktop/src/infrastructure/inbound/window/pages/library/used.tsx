import type { ReactElement } from 'react';

import type { Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb } from '../../../../../application/fleet/said.ts';

// invariant: machines that could not be read are said so, never as none.
function UsedBy({ image }: { readonly image: Image }): ReactElement {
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

// value: whether any image of a list was sized: with none there is no column to draw.
export const isSized = (images: readonly Image[]): boolean =>
    images.some((one) => servedOf(one.size) !== undefined);

// invariant: a size nobody measured is left out, never said 0.
function Sized({ image }: { readonly image: Image }): ReactElement {
    const size = servedOf(image.size);
    return size === undefined ? <td data-none /> : <td className="mono size">{gb(size)}</td>;
}

export function Facts({
    image,
    sized,
}: {
    readonly image: Image;
    readonly sized: boolean;
}): ReactElement {
    return (
        <table className="sp-image-facts">
            <tbody>
                <tr>
                    <th>Used by</th>
                    <UsedBy image={image} />
                </tr>
                {sized ? (
                    <tr>
                        <th>Size</th>
                        <Sized image={image} />
                    </tr>
                ) : null}
            </tbody>
        </table>
    );
}
