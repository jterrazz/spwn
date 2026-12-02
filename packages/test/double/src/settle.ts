import { unseen } from './refused.ts';
import { unclosed } from './world.ts';

// invariant: a test ends with every refusal of a fake system read by the proof and every world it opened closed; any
// other is the test's failure, and a world left open is taken away first. Every file of the kit's tests hands it to
// `afterEach`; the toolchain's preset gives a Bun project no preload to hand it once.

export function settled(): void {
    const worlds = unclosed();
    const refusals = unseen();
    if (worlds.length > 0 || refusals.length > 0) {
        throw new Error(
            `a proof ended with ${worlds.length} world(s) never closed and ${refusals.length} refusal(s) it never read: ${refusals.join('; ')}`,
        );
    }
}
