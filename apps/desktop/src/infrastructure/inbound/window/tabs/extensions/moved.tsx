import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// invariant: while the clone of a shared source has moved, nothing the source declares is read: that is said once, in
// invariant: place of the tab and of each failure under it, over the act that repairs it.
export function Moved({
    here,
    source,
}: {
    readonly here: Here;
    readonly source: string;
}): ReactElement {
    return (
        <Section title={`${here.extension.name} on ${here.spot.name}`}>
            <div className="row two moved">
                <div className="tx">
                    <span className="val">Could not be read</span>
                    <span className="t3">
                        {`It uses the shared source ${source}, whose clone has moved since Spwn read it.`}
                    </span>
                </div>
                <Offer call={{ inputs: { name: source }, name: 'sources.update' }} here={here} row>
                    {`Update ${source}…`}
                </Offer>
            </div>
        </Section>
    );
}
