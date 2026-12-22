import { useState } from 'react';
import type { ReactElement } from 'react';

import { leftName } from '../../../../application/fleet/erased.ts';
import type { Fleet, Offer } from '../../../../application/fleet/gateway.ts';
import type { Call, Image } from '../../../../application/fleet/model.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { parsed } from '../../../../application/routes/route.ts';
import { fresh } from '../parts/fresh.ts';

// value: the acts offered on an image that is there, which its row decides. One to fetch again has no row.
const onRow = (call: Call): boolean => call.unproved === true || call.name === 'images.delete';

// value: a row but its doubt, which the refusal can be the first to say.
const bare = (image: Image): string => JSON.stringify({ ...image, unproved: undefined });

// value: whether the window shows another page than the one the row is on.
const elsewhere = (): boolean => parsed(globalThis.location.hash).route.page !== 'images';

// value: the act as the row read now lets it be asked, with the doubt that row has; or why it is not.
function askedOn(call: Call, was: Image | undefined, read: Read<readonly Image[]>): Call | string {
    if (read.kind !== 'read') {
        return 'The images could not be read again. Nothing changed.';
    }
    const image = String(call.inputs.image);
    const now = read.value.find((one) => one.name === image);
    if (now === undefined) {
        return `${leftName(image)} is no longer on this Mac. Nothing was done.`;
    }
    const { unproved, ...plain } = call;
    const doubtful = now.unproved === true;
    return (was !== undefined && bare(was) !== bare(now)) || (unproved === true && !doubtful)
        ? `${leftName(image)} changed since then. Nothing was done.${elsewhere() ? ' See it in System images.' : ''}`
        : { ...plain, ...(doubtful && { unproved: true }) };
}

// invariant: the act a result leads on to asks its own question and sends nothing by itself. One on an image reads the
// invariant: images again first, and opens only on the row as it stood at the result, with the doubt that row has.
export function Offered({
    images,
    offer,
    perform,
    show,
    source,
}: {
    readonly images: readonly Image[] | undefined;
    readonly offer: Offer;
    readonly perform: (call: Call) => void;
    readonly show: (said: string) => void;
    readonly source: Fleet;
}): ReactElement {
    const [checking, check] = useState(false);
    const [was] = useState(() => images?.find((one) => one.name === offer.call.inputs.image));
    const press = (call: Call): void => {
        if (!onRow(call)) {
            perform(call);
            return;
        }
        check(true);
        fresh(source.images, (read) => {
            check(false);
            const asked = askedOn(call, was, read);
            if (typeof asked === 'string') {
                show(asked);
            } else {
                perform(asked);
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
