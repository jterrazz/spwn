import type { ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { Icon } from '../../parts/icons.tsx';
import { Worded } from '../../parts/worded.tsx';
import type { Held } from './source.tsx';
import type { Spot } from './spots.ts';

export type Here = {
    readonly extension: Extension;
    readonly held: Held;
    readonly spot: Spot;
    // value: drawn inside a card that already names the extension and the place.
    readonly within?: true;
};

export const notRead = (here: Here, word: string): string =>
    `Spwn could not read ${word} on ${here.spot.name}.`;

// invariant: a body no read serves says so in its empty state with no command: commandOf forms the lines of acts, and
// invariant: no call reads these bodies yet.
export function Unserved({ sentence }: { readonly sentence: string }): ReactElement {
    return (
        <div className="empty quiet-answer">
            <Icon name="host" />
            <span>
                <Worded said={sentence} />
            </span>
        </div>
    );
}

export type Power = 'away' | 'on' | 'stopped';

const placeOf = (here: Here) => placed({ devices: here.held.devices ?? [] }, here.spot.id);

// value: whether the place is this device or a machine of it, the one Spwn is open on.
export const isLocal = (here: Here): boolean => placeOf(here).device?.local === true;

// value: whether the row of the machine says it runs, not known for a device, while it is away or between the two.
export function runsOf(here: Here): boolean | undefined {
    const { device, machine } = placeOf(here);
    const power = servedOf(device?.reach ?? UNSERVED) === 'away' ? undefined : machine?.power;
    return power === 'running' ? true : power === 'stopped' ? false : undefined;
}

export function powerOf(here: Here): Power {
    const { device, machine } = placeOf(here);
    if (servedOf(device?.reach ?? UNSERVED) === 'away') {
        return 'away';
    }
    return machine?.power === 'stopped' ? 'stopped' : 'on';
}
