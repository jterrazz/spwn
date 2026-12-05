import { held } from '../../../../kernel/failure/failure.ts';
import { unmarked } from '../../contract/modes.ts';

// invariant: a failure is the marker's when it is the mode `unmarked` itself, or holds it along its causes; it is
// known by the mode, never by its code or its words.
export function isUnmarked(error: unknown): boolean {
    for (let at = held(error); at !== undefined; at = held(at.unwrap())) {
        if (at.mode === unmarked) {
            return true;
        }
    }
    return false;
}
