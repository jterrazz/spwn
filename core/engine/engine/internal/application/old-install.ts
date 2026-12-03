import { refused } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../kernel/failure/mode.ts';

export const oldStands = new Mode({
    code: 'engine.old-install',
    repair: 'remove the old Spwn first, then open Spwn again',
    type: refused,
    when: 'the old Spwn, station, still stands in this home',
});

// value: where the old program stands in a home while it is installed: the folder of its state, then its command.
export function oldPlaces(home: string): readonly string[] {
    return [`${home}/.local/state/station`, `${home}/.local/bin/station`];
}

// invariant: the one residue of the cut (plan amendment 71 (c), STATION-STANDS): the engine refuses to open while the
// old program stands in its home, its state or its command, so that the two never write the owner's ssh configuration
// and his Tailscale table at once. `stands` says whether anything is at a path, a link included; a home with no
// path is no home to read. It is deleted once both Macs are switched.
export async function oldInstall(
    home: string,
    stands: (path: string) => Promise<boolean>,
): Promise<FailureError | undefined> {
    if (home === '') {
        return undefined;
    }
    for (const path of oldPlaces(home)) {
        if (await stands(path)) {
            return oldStands.of(path);
        }
    }
    return undefined;
}
