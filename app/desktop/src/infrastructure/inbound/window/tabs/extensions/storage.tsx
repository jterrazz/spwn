import { Section, ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Storage as Held, Left } from '../../../../../application/fleet/exposed.ts';
import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { useRead } from '../../shell/context.tsx';
import { Exposed } from './exposed.tsx';
import { capital, notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

const SLOTS: readonly Slot[] = ['k1', 'k2', 'k3', 'k4'];

// invariant: the act stands beside what it empties: a machine's empties every folder listed, and this Mac's `.cache`
// invariant: alone, on its own row, so no other row there looks as if Spwn emptied it.
function Rebuilt({
    here,
    rebuilt,
    unsized = 0,
}: {
    readonly here: Here;
    readonly rebuilt: NonNullable<Held['rebuilt']>;
    readonly unsized?: number | undefined;
}): ReactElement {
    const { id: device, isDevice } = here.spot;
    return (
        <Section
            action={
                isDevice ? undefined : (
                    <Offer call={{ inputs: { device }, name: 'storage.free' }} here={here} row>
                        Free space…
                    </Offer>
                )
            }
            description={
                isDevice
                    ? 'Their own tools empty these.'
                    : 'Most tools make these again when they need them.'
            }
            title={isDevice ? 'Caches' : 'What it can free'}
        >
            {rebuilt.map((one) => (
                <div className="row" key={one.name}>
                    <div className="tx">
                        <span>{one.shared ? '.cache' : capital(one.name)}</span>
                        {isDevice && one.shared ? (
                            <span className="t3">Shared by every program</span>
                        ) : null}
                    </div>
                    <span className="mono t2">{gb(one.size)}</span>
                    {isDevice && one.shared ? (
                        <Offer
                            call={{ inputs: { device, folder: '.cache' }, name: 'storage.free' }}
                            here={here}
                            row
                        >
                            Empty…
                        </Offer>
                    ) : null}
                </div>
            ))}
            {unsized === 0 ? null : (
                <div className="row t3">{`${plural(unsized, 'folder')} could not be sized`}</div>
            )}
        </Section>
    );
}

// value: a folder a tool no longer uses, moved where the tool keeps it now; nothing is drawn when none was left.
function Behind({
    follow,
    here,
}: {
    readonly follow: Follow<Served<Left | undefined>>;
    readonly here: Here;
}): null | ReactElement {
    const read = useRead(follow);
    if (read.kind !== 'read' || read.value === undefined || isUnserved(read.value)) {
        return null;
    }
    const { from = `.${read.value.plugin}`, plugin, size, why } = read.value;
    return (
        <Section
            description="Its tool keeps this somewhere else now."
            title="What a tool left behind"
        >
            <div className="row">
                <div className="tx">
                    <span className="mono">{from}</span>
                    {why === undefined ? null : <span className="t3">{why}</span>}
                </div>
                {size === undefined ? null : <span className="mono t2">{size}</span>}
                {why === undefined ? (
                    <Offer
                        call={{ inputs: { on: here.spot.id, plugin }, name: 'storage.move' }}
                        here={here}
                        row
                    >
                        Move it…
                    </Offer>
                ) : null}
            </div>
        </Section>
    );
}

function Disk({ storage }: { readonly storage: Held }): ReactElement {
    const parts = [
        ...storage.parts.map((one, at) => ({ ...one, slot: SLOTS[at % SLOTS.length] ?? 'rest' })),
        ...(storage.rest === undefined ? [] : [{ ...storage.rest, slot: 'rest' as const }]),
    ];
    return (
        <Section description={`${gb(storage.total)} in all`} pad title="What its disk holds">
            <ShareBar
                parts={parts.map((one) => ({
                    name: `${one.name}: ${gb(one.size)}`,
                    share: one.size / storage.total,
                    slot: one.slot,
                }))}
                size="big"
            />
            <div className="legend">
                {parts.map((one) => (
                    <span key={one.name}>
                        <i style={{ background: `var(--${one.slot})` }} />
                        {one.name} <b>{gb(one.size)}</b>
                    </span>
                ))}
                <span>
                    <i style={{ background: 'var(--s3)' }} />
                    Free <b>{gb(storage.free)}</b>
                </span>
            </div>
        </Section>
    );
}

// invariant: what the images take stands on its own, out of the bar and of its total, which may already hold them.
function Kept({ images }: { readonly images: number }): ReactElement {
    return (
        <Section title="System images">
            <div className="row">
                <div className="tx">
                    <span>Kept to make new machines.</span>
                    <span className="t3">Not added to the total above.</span>
                </div>
                <span className="mono t2">{gb(images)}</span>
            </div>
        </Section>
    );
}

export function Storage({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.storage(here.spot.id), [fleet, here.spot.id]);
    const left = useMemo(() => fleet.left?.(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what its disk holds')}>
            {(storage) => (
                <>
                    <Disk storage={storage} />
                    {storage.images === undefined ? null : <Kept images={storage.images} />}
                    {storage.rebuilt === undefined ? null : (
                        <Rebuilt here={here} rebuilt={storage.rebuilt} unsized={storage.unsized} />
                    )}
                    {left === undefined ? null : <Behind follow={left} here={here} />}
                </>
            )}
        </Exposed>
    );
}
