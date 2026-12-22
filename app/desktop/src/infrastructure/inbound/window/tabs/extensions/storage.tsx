import { Section, ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Storage as Held } from '../../../../../application/fleet/exposed.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { InTerminal } from '../../parts/line.tsx';
import { Exposed } from './exposed.tsx';
import { capital, notRead } from './here.tsx';
import type { Here } from './here.tsx';

const SLOTS: readonly Slot[] = ['k1', 'k2', 'k3', 'k4'];

// value: what its tools rebuild by themselves, which is what there is to free, and the line that frees it.
function Rebuilt({
    here,
    rebuilt,
    unsized = 0,
}: {
    readonly here: Here;
    readonly rebuilt: NonNullable<Held['rebuilt']>;
    readonly unsized?: number | undefined;
}): ReactElement {
    return (
        <Section
            description="Its tools make these again when they need them."
            title="What it can free"
        >
            {rebuilt.map((one) => (
                <div className="row" key={one.name}>
                    <span className="tx">{capital(one.name)}</span>
                    <span className="mono t2">{gb(one.size)}</span>
                </div>
            ))}
            {unsized === 0 ? null : (
                <div className="row t3">{`${plural(unsized, 'folder')} could not be sized`}</div>
            )}
            <div className="row">
                <InTerminal
                    line={lineAt(
                        here.spot.isDevice
                            ? 'storage free --on {place} --folder .cache'
                            : 'storage free --on {place}',
                        here.spot.id,
                    )}
                />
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

export function Storage({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.storage(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what its disk holds')}>
            {(storage) => (
                <>
                    <Disk storage={storage} />
                    {storage.rebuilt === undefined ? null : (
                        <Rebuilt here={here} rebuilt={storage.rebuilt} unsized={storage.unsized} />
                    )}
                </>
            )}
        </Exposed>
    );
}
