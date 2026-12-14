import { useCallback, useEffect, useMemo, useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Act } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { useAsk } from '../../shell/ask.tsx';
import { useFleet } from '../../shell/fleeted.tsx';
import { useAnnounce } from '../../shell/navigation.tsx';

// value: one read followed for as long as the part that draws it is drawn: waiting until its first answer.
export function useRead<T>(follow: Follow<T>): Read<T> {
    const [read, setRead] = useState<Read<T>>({ kind: 'waiting' });
    useEffect(() => follow(setRead), [follow]);
    return read;
}

export function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: how a page acts: what an act says from its call, whether the source carries it, and running it.
export type Acting = {
    readonly closed: (call: Call) => boolean;
    readonly run: (call: Call) => void;
};

// invariant: every act is said from its call and asked first (ADR-023); only what the owner confirmed runs, and what
// it became is said in the live region. A call the source does not carry draws its button closed.
export function useActing(view: View): Acting {
    const { fleet } = useFleet();
    const ask = useAsk();
    const announce = useAnnounce();
    const said = useCallback((call: Call): Act => actOf(call, view, fleet.built), [view, fleet]);
    const run = useCallback(
        (call: Call): void => {
            void (async () => {
                const answer = await ask(said(call));
                if (answer === undefined) {
                    return;
                }
                const ran = await fleet.run(call, answer);
                announce(ran.said);
            })();
        },
        [ask, said, fleet, announce],
    );
    return useMemo(
        () => ({ closed: (call: Call) => 'waits' in said(call).command, run }),
        [said, run],
    );
}
