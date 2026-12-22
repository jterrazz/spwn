import type { Seen } from '../../../../kernel/call/call.ts';
import { mismatch, typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { markOf, shownOf } from '../../../../kernel/confirmation/known.ts';
import { changed } from '../../contract/modes.ts';

// value: what an act on a device is about, as a person reads it, and its mark: the host of a link, the key and the
// families of a pairing, or the way or the admission a forgetting takes.
export function seenOf(name: string, now: string): Seen {
    return { now, seen: markOf(now, name) };
}

// invariant: an act runs for what its person was shown: a word that carries the mark of anything else runs nothing and
// is asked again, with what is there now. A word with no mark, a script's or an older face's, is held to none.
export function unchanged(context: Context, name: string, { now, seen }: Seen): void {
    const shown = shownOf(context);
    if (shown !== '' && shown !== seen) {
        throw changed.asking(`${name}: ${now}`, seen);
    }
    const typed = typedOf(context);
    if (typed !== '' && typed !== name) {
        throw mismatch.of(`${typed}, where the command acts on ${name}`);
    }
}
