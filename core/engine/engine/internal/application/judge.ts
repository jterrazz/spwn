import { mark } from '../../../../extension/display.ts';
import type { Verdict } from '../../contract/judge.ts';

// value: what a face of another build is told, whichever of the two is the other's elder, and what repairs it: Spwn
// holds its engine, so the two meet when the app was replaced while an engine of the build before still answers.
const twoBuilds =
    'The engine and this app are of two builds. Nothing is read until they match: quit Spwn and open it again.';

// invariant: a face is of this build by its mark, to the letter, or of another: no mark is older, and none is refused.
export function judge(input: { readonly mark: string }): Verdict {
    if (input.mark === '') {
        return {
            compatible: false,
            says: 'No build mark was supplied. Run engine judge --mark with the extension surface mark of the app to check compatibility.',
        };
    }
    return input.mark === mark ? { compatible: true } : { compatible: false, says: twoBuilds };
}
