import type { ReactElement, ReactNode } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import type { Here } from './here.tsx';

// invariant: an act is offered only where the source carries it for this place, and every one is asked first.
export function Offer({
    call,
    children,
    here,
    row = false,
}: {
    readonly call: Call;
    readonly children: ReactNode;
    readonly here: Here;
    // value: beside a value in its row, rather than under what the section says.
    readonly row?: boolean;
}): null | ReactElement {
    const { fleet, run } = here.held;
    return fleet.built(call.name, call) ? (
        <button
            className={row ? 'btn sm ghost' : 'btn sm foot offer'}
            onClick={() => {
                run(call);
            }}
            type="button"
        >
            {children}
        </button>
    ) : null;
}
