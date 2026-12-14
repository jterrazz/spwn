import { useCallback } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import type { IconName } from '../../parts/icons.tsx';
import { useAsk } from '../../shell/ask.tsx';
import { useAnnounce } from '../../shell/navigation.tsx';

// invariant: every act of the Library is confirmed through the Ask port first (ADR-023), its command line formed by
// commandOf alone, and it runs only on the answer the owner gave; what it became is said in the live region.
export function useAct(fleet: Fleet, view: () => View): (call: Call) => Promise<void> {
    const ask = useAsk();
    const announce = useAnnounce();
    return useCallback(
        async (call: Call): Promise<void> => {
            const answer = await ask(actOf(call, view(), fleet.built));
            if (answer === undefined) {
                return;
            }
            const ran = await fleet.run(call, answer);
            announce(ran.said);
        },
        [ask, announce, fleet, view],
    );
}

// value: the icons a Machinefile may name; one the parts do not draw is the plain cube.
const ICONS: Readonly<Record<string, IconName>> = {
    bug: 'bug',
    calc: 'calc',
    chart: 'chart',
    code: 'code',
    film: 'film',
    headset: 'headset',
    host: 'host',
    pen: 'pen',
    scale: 'scale',
    search: 'search',
    server: 'server',
    servercog: 'servercog',
    telescope: 'telescope',
    term: 'term',
    usersearch: 'usersearch',
    wrench: 'wrench',
};

export const iconNamed = (icon: string | undefined): IconName =>
    (icon === undefined ? undefined : ICONS[icon]) ?? 'cube';
