import { unclosed } from './bin.ts';
import { unread } from './refused.ts';

// invariant: a test ends with every refusal of an emulated system read by the proof and every bin it opened closed; any
// other is the test's failure, and a bin left open is taken away first. Every file of the system's tests hands it to
// `afterEach`; the toolchain's preset gives a Bun project no preload to hand it once.

export function settled(): void {
    const bins = unclosed();
    const refusals = unread();
    if (bins.length > 0 || refusals.length > 0) {
        throw new Error(
            `a proof ended with ${bins.length} bin(s) never closed and ${refusals.length} refusal(s) it never read: ${refusals.join('; ')}`,
        );
    }
}
