import type { ReactElement } from 'react';

import type { Foreseen } from '../../../../application/fleet/foreseen.ts';
import { givenBy } from '../../../../application/fleet/scoped.ts';
import { Icon } from '../parts/icons.tsx';

// invariant: what a file lets its machines ask of Spwn is named before any of them exists, from the very preview the
// invariant: press covers and from no other read, so what is said and what is given cannot differ.
export function Given({
    later,
    seen,
}: {
    readonly later: boolean;
    readonly seen: Foreseen;
}): null | ReactElement {
    const given = givenBy(seen.gives);
    return given.length === 0 ? null : (
        <div className="giving">
            <h3 id="giving">
                {later
                    ? 'Given once you review and apply the file'
                    : 'Given as soon as you spawn it'}
            </h3>
            <ul aria-labelledby="giving">
                {given.map(({ detail, title }) => (
                    <li key={detail}>
                        <Icon name={title.startsWith('Protected') ? 'lock' : 'key'} />
                        <span>{title}</span>
                        <span className="t3">{detail}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
