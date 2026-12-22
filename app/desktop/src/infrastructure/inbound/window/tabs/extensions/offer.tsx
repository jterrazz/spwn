import type { ReactElement, ReactNode } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import type { Here } from './here.tsx';

// invariant: an act is offered only where the source carries it for this place, and every one is asked first.
export function Offer({
    call,
    children,
    here,
}: {
    readonly call: Call;
    readonly children: ReactNode;
    readonly here: Here;
}): null | ReactElement {
    const { fleet, run } = here.held;
    return fleet.built(call.name, call) ? (
        <button
            className="btn sm foot"
            onClick={() => {
                run(call);
            }}
            style={{ alignSelf: 'flex-start' }}
            type="button"
        >
            {children}
        </button>
    ) : null;
}
