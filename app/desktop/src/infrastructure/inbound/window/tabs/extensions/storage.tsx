import { Dot, Section, ShareBar } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Storage as Held, Image, Left } from '../../../../../application/fleet/exposed.ts';
import { useOf, withImages } from '../../../../../application/fleet/kept.ts';
import type { Beside, Held as Kept } from '../../../../../application/fleet/kept.ts';
import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { capital, gb, percent, plural } from '../../../../../application/fleet/said.ts';
import { slotAt } from '../../parts/slots.ts';
import { useRead } from '../../shell/context.tsx';
import { Exposed } from './exposed.tsx';
import { isLocal, notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// invariant: the act stands beside what it empties: a machine's empties every folder listed, and this Mac's `.cache`
// invariant: alone, on its own row, so no other row there looks as if Spwn emptied it.
function Rebuilt({
    here,
    rebuilt = [],
    unsized = [],
}: {
    readonly here: Here;
    readonly rebuilt?: Held['rebuilt'];
    readonly unsized?: Held['unsized'];
}): ReactElement {
    const { id: device, isDevice } = here.spot;
    return (
        <Section
            action={
                isDevice || rebuilt.length === 0 ? undefined : (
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
            {unsized.map((one) => (
                <div className="row" key={one.name}>
                    <div className="tx">
                        <span className="mono">{one.name}</span>
                    </div>
                    <span className="t3">
                        {one.slow === true ? 'Took too long to size' : 'Could not be read'}
                    </span>
                </div>
            ))}
        </Section>
    );
}

// value: why an image fetched stays.
function whyKept(kept: 'unproved' | readonly string[]): string {
    if (kept === 'unproved') {
        return 'Kept: Spwn cannot tell who fetched it';
    }
    return kept.length === 0
        ? 'Kept: a machine may share its disk'
        : `Kept: ${kept.join(', ')} may share its disk; delete ${kept.length === 1 ? 'it' : 'them'} to free it`;
}

// value: the images fetched for machines that no image uses any more, with one act for those nothing holds.
function Fetched({
    here,
    fetched = [],
}: {
    readonly here: Here;
    readonly fetched?: Held['fetched'];
}): null | ReactElement {
    if (fetched.length === 0) {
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
            description="Fetched to make a System image, and no image uses them now."
            title="Fetched images left"
        >
            {fetched.map((one, at) => (
                <div className="row" key={`${one.name} ${String(at)}`}>
                    <div className="tx">
                        <span className="mono">{one.name}</span>
                        {one.kept === undefined ? null : (
                            <span className="t3">{whyKept(one.kept)}</span>
                        )}
                    </div>
                    {one.size === undefined ? null : (
                        <span className="mono t2">{gb(one.size)}</span>
                    )}
                </div>
            ))}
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

// invariant: an image nobody sized is said to be left out, never counted for 0.
function Unsized({ count }: { readonly count: number }): null | ReactElement {
    return count === 0 ? null : (
        <span className="t3">{`${plural(count, 'more System image')} could not be sized.`}</span>
    );
}

function Disk({ storage, unmeasured }: Kept): ReactElement {
    const { full, used } = useOf(storage);
    const parts = [
        ...storage.parts.map((one, at) => ({ ...one, slot: slotAt(at) })),
        ...(storage.rest === undefined ? [] : [{ ...storage.rest, slot: 'rest' as const }]),
    ];
    return (
        <Section
            action={
                full ? (
                    <span className="st">
                        <Dot tone="warn" />
                        {`${percent(used)} used`}
                    </span>
                ) : undefined
            }
            description={`${gb(storage.total)} in all`}
            pad
            title="What its disk holds"
        >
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
            <Unsized count={unmeasured} />
            {storage.unsized === undefined ? null : (
                <span className="t3">
                    {`${plural(storage.unsized.length, 'cache folder')} could not be sized, so counted in ${storage.rest?.name ?? 'what it holds'}.`}
                </span>
            )}
        </Section>
    );
}

// value: what is said of images that stand out of the bar: whether the disk above already counts them, and in what.
function countedIn({ counted }: Beside, { rest }: Held): string {
    if (counted === 'maybe') {
        return 'May already be counted above.';
    }
    return counted === 'no'
        ? 'On another disk, not counted above.'
        : `Already counted in ${rest?.name ?? 'the disk'} above.`;
}

function Whole({ beside, storage, unmeasured }: Kept): ReactElement {
    return beside === undefined ? (
        <Disk storage={storage} unmeasured={unmeasured} />
    ) : (
        <>
            <Disk storage={storage} unmeasured={0} />
            <Section description="Kept to make new machines." title="System images">
                <div className="row">
                    <div className="tx">
                        <span>{countedIn(beside, storage)}</span>
                        {beside.shared === true ? (
                            <span className="t3">Some share a base, counted in each.</span>
                        ) : null}
                        <Unsized count={unmeasured} />
                    </div>
                    <span className="mono t2">
                        {beside.shared === true ? `up to ${gb(beside.size)}` : gb(beside.size)}
                    </span>
                </div>
            </Section>
        </>
    );
}

// invariant: the disk is drawn whether or not the images are read: what they take is then in what else it holds.
function Imaged({
    images,
    storage,
}: {
    readonly images: Follow<readonly Image[]>;
    readonly storage: Held;
}): ReactElement {
    const read = useRead(images);
    return <Whole {...withImages(storage, read.kind === 'read' ? read.value : [])} />;
}

export function Storage({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.storage(here.spot.id), [fleet, here.spot.id]);
    // value: the System images are this Mac's: no read says those of another one.
    const mac = here.spot.isDevice && isLocal(here);
    const left = useMemo(() => fleet.left?.(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what its disk holds')}>
            {(storage) => (
                <>
                    {mac ? (
                        <Imaged images={fleet.images} storage={storage} />
                    ) : (
                        <Whole storage={storage} unmeasured={0} />
                    )}
                    {storage.rebuilt === undefined && storage.unsized === undefined ? null : (
                        <Rebuilt here={here} rebuilt={storage.rebuilt} unsized={storage.unsized} />
                    )}
                    <Fetched fetched={storage.fetched} here={here} />
                    {left === undefined ? null : <Behind follow={left} here={here} />}
                </>
            )}
        </Exposed>
    );
}
