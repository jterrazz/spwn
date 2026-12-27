import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Storage as Held } from '../../../../../application/fleet/exposed.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// value: what every image fetched takes, and apart from it what a free gives back now, when that is known.
function Taken({ frees, size, unsized }: NonNullable<Held['fetches']>): ReactElement {
    return (
        <div className="row">
            <div className="tx">
                <span>On this disk</span>
                {frees === undefined ? null : (
                    <span className="t3">
                        {frees === 0 ? 'None can be freed now.' : `${gb(frees)} can be freed now.`}
                    </span>
                )}
                {unsized === undefined ? null : (
                    <span className="t3">{`${plural(unsized, 'more image')} could not be sized.`}</span>
                )}
            </div>
            {size === 0 ? null : <span className="mono t2">{gb(size)}</span>}
        </div>
    );
}

// value: the images fetched for machines: what they take, then each one no image uses any more, with one act for those
// value: nothing holds.
export function Fetched({
    here,
    storage: { fetched = [], fetches },
}: {
    readonly here: Here;
    readonly storage: Pick<Held, 'fetched' | 'fetches'>;
}): null | ReactElement {
    if (fetched.length === 0 && fetches === undefined) {
        return null;
    }
    const call = {
        inputs: { device: here.spot.id, folder: 'images' },
        name: 'storage.free',
    } as const;
    return (
        <Section
            action={
                fetched.every((one) => one.kept !== undefined) ? undefined : (
                    <Offer call={call} here={here} row>
                        Free images…
                    </Offer>
                )
            }
            description="Downloaded to make System images, which share this space with them."
            title="Fetched images"
        >
            {fetches === undefined ? null : <Taken {...fetches} />}
            {fetched.map((one, at) => (
                <div className="row" key={`${one.name} ${String(at)}`}>
                    <div className="tx">
                        <span className="mono">{one.name}</span>
                        <span className="t3">
                            {one.kept === undefined ? 'No image uses it now.' : `Kept: ${one.kept}`}
                        </span>
                    </div>
                    {one.size === undefined ? null : (
                        <span className="mono t2">{gb(one.size)}</span>
                    )}
                </div>
            ))}
        </Section>
    );
}
