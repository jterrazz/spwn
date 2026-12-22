import type { Marked } from '../../../../kernel/call/call.ts';
import { mismatch, typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shownOf } from '../../../../kernel/confirmation/shown.ts';
import { changed } from '../../contract/modes.ts';
import { encoded } from '../domain/key.ts';
import type { Crypto } from '../domain/key.ts';

// value: what an act on a device is about, as a person reads it, and the mark of it.
export function seenOf(crypto: Crypto, name: string, now: string): Marked {
    const read = crypto.encode(JSON.stringify([name, now]));
    return { now, seen: encoded(crypto.digest(read)).slice(0, 16) };
}

// invariant: an act runs for what its person was shown: a word that carries the mark of anything else runs nothing and
// is asked again, with what is there now. A word with no mark, a script's or an older face's, is held to none.
export function unchanged(context: Context, name: string, { now, seen }: Marked): void {
    const shown = shownOf(context);
    if (shown !== '' && shown !== seen) {
        throw changed.asking(`${name}: ${now}`, seen);
    }
    const typed = typedOf(context);
    if (typed !== '' && typed !== name) {
        throw mismatch.of(`${typed}, where the command acts on ${name}`);
    }
}
