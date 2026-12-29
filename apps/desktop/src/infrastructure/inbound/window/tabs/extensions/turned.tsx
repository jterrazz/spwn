import { Section } from '@spwn/components/graphite';
import { createContext, useMemo } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Standing } from '../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Read as Reading, Served } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { Worded } from '../../parts/worded.tsx';
import { useRead } from '../../shell/context.tsx';
import type { Here } from './here.tsx';
import { Moved } from './moved.tsx';
import { Offer } from './offer.tsx';
import { OriginGlyph } from './why.tsx';
import type { Why } from './why.tsx';

// value: whether the Machinefile of the place is what turns on the extension drawn.
export const ByFile = createContext(false);

const FROM = {
    all: 'Chosen for all machines',
    default: 'By default',
    file: 'By its Machinefile',
    switch: 'Chosen for this machine',
} as const;

const GLYPHS = { all: 'stack', default: 'stack', file: 'file', switch: 'pen' } as const;

const RANKS = { all: 1, default: 0, switch: 2 } as const;

function whyOf(standing: Standing, from: keyof typeof FROM, here: Here): Why {
    if (from === 'file') {
        return {
            declared: `extensions: ${here.extension.id}`,
            kind: 'machinefile',
            machinefile: standing.file ?? 'Its Machinefile',
            value: capital(standing.state),
        };
    }
    const chain = [
        { name: 'Default', value: standing.default },
        { name: 'All machines', value: standing.all },
        { name: here.spot.name, value: standing.own },
    ];
    return {
        chain: chain.map(({ name, value }) => ({ name, value: capital(value ?? '') })),
        kind: 'levels',
        winner: RANKS[from],
    };
}

const turn = (here: Here, to: 'off' | 'on' | 'unset') => ({
    inputs: { extension: here.extension.id, on: here.spot.id },
    name: `extensions.${to}`,
});

function Ways({
    here,
    standing: { all, from, state },
}: {
    readonly here: Here;
    readonly standing: Standing;
}): ReactElement {
    return (
        <>
            {from === 'switch' ? (
                <Offer call={turn(here, 'unset')} here={here} row>
                    {all === undefined ? 'Use the default…' : "Use All machines' choice…"}
                </Offer>
            ) : null}
            <Offer call={turn(here, state === 'on' ? 'off' : 'on')} here={here} row>
                {state === 'on' ? 'Turn off…' : 'Turn on…'}
            </Offer>
        </>
    );
}

// invariant: the button that turns an extension off is where it is turned on again, and a choice of this machine says
// invariant: how to go back. A Machinefile that decides leaves no button, for the engine refuses one.
function Switch({
    here,
    standing,
}: {
    readonly here: Here;
    readonly standing: Standing;
}): ReactElement {
    const { from, state } = standing;
    const open = state !== 'unread' && from !== 'file';
    return (
        <Section
            description={state === 'off' ? 'Nothing it holds was deleted.' : undefined}
            title={`${here.extension.name} on ${here.spot.name}`}
        >
            <div className="row">
                <div className="tx">
                    <span className="val">
                        {state === 'unread' ? 'Could not be read' : capital(state)}
                    </span>
                    {state === 'unread' && standing.says !== undefined ? (
                        <span className="t3">
                            <Worded said={standing.says} />
                        </span>
                    ) : null}
                </div>
                {from === undefined ? null : (
                    <OriginGlyph
                        glyph={GLYPHS[from]}
                        said={FROM[from]}
                        why={whyOf(standing, from, here)}
                    />
                )}
                {open ? <Ways here={here} standing={standing} /> : null}
            </div>
        </Section>
    );
}

type Answered = Exclude<Reading<Served<Standing>>, { readonly kind: 'waiting' }>;

// value: the extensions whose own page asks what turning them on means, so a bare « Turn on » never stands in its place.
const ASKS_ITSELF: ReadonlySet<string> = new Set(['servers']);

// value: what is known of an extension on a place, or none where no engine serves it.
function stoodAt(read: Answered): Standing | undefined {
    if (read.kind === 'unread') {
        return { says: read.said, state: 'unread' };
    }
    return isUnserved(read.value) ? undefined : read.value;
}

function Read({
    children,
    follow,
    here,
}: {
    readonly children: ReactNode;
    readonly follow: ReturnType<NonNullable<Fleet['standing']>>;
    readonly here: Here;
}): ReactNode {
    const read = useRead(follow);
    if (read.kind === 'waiting') {
        return children;
    }
    const standing = stoodAt(read);
    if (standing?.moved !== undefined) {
        return <Moved here={here} source={standing.moved} />;
    }
    const asks =
        standing?.state === 'off' && standing.from !== 'file' && ASKS_ITSELF.has(here.extension.id);
    if (standing === undefined || standing.state === 'absent' || asks) {
        return children;
    }
    return (
        <>
            {standing.state === 'off' ? null : (
                <ByFile.Provider value={standing.from === 'file'}>{children}</ByFile.Provider>
            )}
            <Switch here={here} standing={standing} />
        </>
    );
}

// value: what an extension draws for a place while it is on there, over whether it is on, why, and the way to change it.
export function Turned({
    children,
    here,
}: {
    readonly children: ReactNode;
    readonly here: Here;
}): ReactNode {
    const { fleet } = here.held;
    const { id } = here.extension;
    const follow = useMemo(() => fleet.standing?.(id, here.spot.id), [fleet, id, here.spot.id]);
    return follow === undefined ? (
        children
    ) : (
        <Read follow={follow} here={here}>
            {children}
        </Read>
    );
}
