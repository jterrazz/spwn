import { useCallback, useMemo } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { useRetry } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { valueOf } from './post.ts';

// value: the fleet as an act is said from: what the page has read of it, at the clock's instant.
export function usePost() {
    const { clock, fleet } = usePage();
    const [devices, slow] = useRetry(fleet.devices);
    const extensions = useRead(fleet.extensions);
    const images = useRead(fleet.images);
    const leftovers = useRead(fleet.leftovers);
    const library = useRead(fleet.library);
    const operations = useRead(fleet.operations);
    const rules = useRead(fleet.rules);
    const view = useMemo<View>(() => {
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
    return { devices, slow, view };
}

// invariant: an act is asked first (ADR-023) with the words and the command line fleet forms from its call; it runs
// only on the owner's answer, and what it became is said in the live region, a failure too, never dropped.
export function useAct(view: View): (call: Call) => void {
    const { announce, ask, begin, fleet } = usePage();
    return useCallback(
        (call: Call): void => {
            begin(async () => {
                const act = actOf(call, view, fleet.built);
                const answer = await ask(act);
                if (answer === undefined) {
                    return;
                }
                const ran = await fleet.run(act.call, answer);
                announce(ran.said);
            });
        },
        [announce, ask, begin, fleet, view],
    );
}

export function useView(): View {
    return usePost().view;
}
