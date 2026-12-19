import { guest, guestMarker } from '@spwn/test/bin';

import { real } from './world.ts';
import type { Open, World } from './world.ts';

export { strangers } from './world.ts';

// value: whether this host is a marked throwaway guest, where the real kernel's folders may be the host's.
export const marked = guest(guestMarker);

// invariant: a test of what only the real kernel holds (another owner, a pipe, a hard link out of the ground, case
// folded and normalised names, the memory of the process) runs on the real kernel alone, where the host says it is a
// marked throwaway guest, and composes no emulated machine: the emulator refuses a name of another owner until cases
// prove it, and such a test awaits the host's own I/O and timers, which no emulated clock may wait on.
export function realKernels(): readonly (readonly ['real', Open])[] {
    const worlds: World[] = [];
    afterEach(() => {
        for (const world of worlds.splice(0)) {
            world.end();
        }
    });
    return (marked ? [real] : []).map((make) => [
        'real',
        async () => {
            const world = make();
            worlds.push(world);
            return await world.open();
        },
    ]);
}
