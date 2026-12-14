import { Dot } from '@spwn/components/graphite';
import type { ComponentType, ReactElement } from 'react';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Spot } from './levels.ts';
import type { Held } from './source.tsx';

export type Here = {
    readonly extension: Extension;
    readonly held: Held;
    readonly resolved: Resolved | undefined;
    readonly spot: Spot;
};

export const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

// invariant: a body no read serves says so in its empty state with no command: commandOf forms the lines of acts, and
// invariant: no call reads these bodies yet.
export function Unserved({ sentence }: { readonly sentence: string }): ReactElement {
    const { announce: say } = usePage();
    return (
        <EmptyState
            docs={() => {
                say('The docs open in your browser');
            }}
            sentence={sentence}
        />
    );
}

// invariant: a read the engine could not answer says the engine's own sentence in place, beside a red dot.
export function Unread({ said }: { readonly said: string }): ReactElement {
    return (
        <div className="row">
            <Dot tone="bad" />
            <span className="tx">
                <b>{said}</b>
            </span>
        </div>
    );
}

// invariant: a body no fleet read serves is drawn as its empty state on every source: the fixture's figures never
// invariant: stand in for a read.
export function unserved(word: string): ComponentType<{ readonly here: Here }> {
    function Body({ here }: { readonly here: Here }): ReactElement {
        return (
            <Unserved
                sentence={`${here.extension.name} on ${here.spot.name} is not read yet: no engine call serves ${word}.`}
            />
        );
    }
    return Body;
}

export type Power = 'away' | 'on' | 'stopped';

export function powerOf(here: Here): Power {
    const { device, machine } = placed(
        { devices: here.held.devices ?? [], library: [], now: 0, operations: [] },
        here.spot.id,
    );
    if (servedOf(device?.reach ?? UNSERVED) === 'away') {
        return 'away';
    }
    return machine === undefined || machine.power === 'running' ? 'on' : 'stopped';
}
