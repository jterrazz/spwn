import { useCallback, useMemo } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { working } from '../../../../../application/gateway/work.ts';
import { useAsk } from '../../shell/ask.tsx';
import { useFleet, useRead } from '../../shell/fleeted.tsx';
import { useAnnounce } from '../../shell/navigation.tsx';
import { valueOf } from './post.ts';

// value: the fleet as an act is said from: what the page has read of it, at the clock's instant.
export function useView(): View {
    const { clock, fleet } = useFleet();
    const devices = useRead(fleet.devices);
    const extensions = useRead(fleet.extensions);
    const images = useRead(fleet.images);
    const leftovers = useRead(fleet.leftovers);
    const library = useRead(fleet.library);
    const operations = useRead(fleet.operations);
    const rules = useRead(fleet.rules);
    return useMemo(() => {
        const [extended, imaged, left, ruled] = [
            valueOf(extensions),
            valueOf(images),
            valueOf(leftovers),
            valueOf(rules),
        ];
        return {
            devices: valueOf(devices) ?? [],
            ...(extended === undefined ? {} : { extensions: extended }),
            ...(imaged === undefined ? {} : { images: imaged }),
            ...(left === undefined ? {} : { leftovers: left }),
            library: valueOf(library) ?? [],
            now: clock(),
            operations: valueOf(operations) ?? [],
            ...(ruled === undefined || isUnserved(ruled) ? {} : { rules: ruled }),
            usual: fleet.usual,
        };
    }, [clock, devices, extensions, fleet.usual, images, leftovers, library, operations, rules]);
}

// invariant: an act is asked first (ADR-023) with the words and the command line fleet forms from its call; it runs
// only on the owner's answer, and what it became is said in the live region, a failure too, never dropped.
export function useAct(view: View): (call: Call) => void {
    const { fleet } = useFleet();
    const ask = useAsk();
    const announce = useAnnounce();
    const work = useMemo(
        () =>
            working((error) => {
                announce(error instanceof Error ? error.message : 'The act could not run.');
            }),
        [announce],
    );
    return useCallback(
        (call: Call): void => {
            work.begin(async () => {
                const answer = await ask(actOf(call, view, fleet.built));
                if (answer === undefined) {
                    return;
                }
                const ran = await fleet.run(call, answer);
                announce(ran.said);
            });
        },
        [announce, ask, fleet, view, work],
    );
}
