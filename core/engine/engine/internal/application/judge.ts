import { mark } from '../../../../extension/display.ts';
import type { Verdict } from '../../contract/judge.ts';

// value: what a face of another build is told, whichever of the two is the other's elder.
const twoBuilds = 'The engine and this app are of two builds. Nothing is read until they match.';

// invariant: a face is of this build by its mark, to the letter, or of another: no mark is older, and none is refused.
export function judge(input: { readonly mark: string }): Verdict {
    return input.mark === mark ? { compatible: true } : { compatible: false, says: twoBuilds };
}
