import type { ReactElement } from 'react';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { Icon } from '../../parts/icons.tsx';
import type { Spot } from './levels.ts';
import type { Held } from './source.tsx';

export type Here = {
    readonly extension: Extension;
    readonly held: Held;
    readonly resolved: Resolved | undefined;
    readonly spot: Spot;
    // value: drawn inside a card that already names the extension and the place.
    readonly within?: true;
};

export const notRead = (here: Here, word: string): string =>
    `Spwn could not read ${word} on ${here.spot.name}.`;

export const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

// invariant: a body no read serves says so in its empty state with no command: commandOf forms the lines of acts, and
// invariant: no call reads these bodies yet.
export function Unserved({ sentence }: { readonly sentence: string }): ReactElement {
    return (
        <div className="empty quiet-answer">
            <Icon name="host" />
            <span>{sentence}</span>
        </div>
    );
}

export type Power = 'away' | 'on' | 'stopped';

const placeOf = (here: Here) =>
    placed(
        { devices: here.held.devices ?? [], library: [], now: 0, operations: [] },
        here.spot.id,
    );

// value: whether the place is this device or a machine of it, the one Spwn is open on.
export const isLocal = (here: Here): boolean => placeOf(here).device?.local === true;

export function powerOf(here: Here): Power {
    const { device, machine } = placeOf(here);
    if (servedOf(device?.reach ?? UNSERVED) === 'away') {
        return 'away';
    }
    return machine === undefined || machine.power === 'running' ? 'on' : 'stopped';
}
