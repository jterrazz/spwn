import { useCallback, useMemo } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { failedOf } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { onceRead, passed, useRefused } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { valueOf } from './post.ts';

// value: the fleet as an act is said from: what the page has read of it, at the clock's instant.
export function usePost() {
    const { clock, fleet } = usePage();
    const devices = useRead(fleet.devices);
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
    return { devices, view };
}

// invariant: an act is asked first with the words and the command line fleet forms from its call; it runs
// only on the owner's answer, and what it became is said in the live region, a refusal in place, never dropped.
export function useAct(view: View): {
    readonly act: (call: Call) => void;
    readonly refused: Refused | undefined;
} {
    const { announce, ask, begin, fleet } = usePage();
    const { refuse, refused } = useRefused();
    const act = useCallback(
        function perform(call: Call): void {
            const again: () => void = onceRead(
                { begin, fleet },
                () => {
                    perform(call);
                },
                (said) => {
                    refuse(said, again);
                },
            );
            refuse();
            begin(async () => {
                const said = actOf(call, view, fleet.built);
                const answer = await ask(said);
                if (answer === undefined) {
                    return;
                }
                const ran = await fleet.run(said.call, answer);
                if (failedOf(ran)) {
                    // invariant: a refusal with a way out is the notice that holds its button, and is said there alone.
                    refuse(
                        ran.offer === undefined ? ran.said : undefined,
                        ran.old === true ? again : undefined,
                    );
                } else {
                    passed(ran, { announce, refuse });
                }
            });
        },
        [announce, ask, begin, fleet, refuse, view],
    );
    return { act, refused };
}

export function useView(): View {
    return usePost().view;
}
