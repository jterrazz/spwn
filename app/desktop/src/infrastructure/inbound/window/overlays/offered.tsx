import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet, Offer } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { fresh } from '../parts/fresh.ts';

// invariant: the act a result leads on to asks its own question and sends nothing by itself. One offered for a doubt
// invariant: reads the images again first, and opens only while the doubt still stands.
export function Offered({
    offer,
    perform,
    show,
    source,
}: {
    readonly offer: Offer;
    readonly perform: (call: Call) => void;
    readonly show: (said: string) => void;
    readonly source: Fleet;
}): ReactElement {
    const [checking, check] = useState(false);
    const press = (call: Call): void => {
        if (!call.unproved) {
            perform(call);
            return;
        }
        check(true);
        fresh(source.images, (read) => {
            check(false);
            if (read.kind !== 'read') {
                show('The images could not be read again. Nothing changed.');
            } else if (
                read.value.some((one) => one.name === call.inputs.image && one.unproved === true)
            ) {
                perform(call);
            } else {
                show('It changed since then. See it in System images.');
            }
        });
    };
    return (
        <button
            aria-busy={checking}
            className="btn sm"
            disabled={checking}
            onClick={() => {
                press(offer.call);
            }}
            type="button"
        >
            {offer.verb}
        </button>
    );
}
