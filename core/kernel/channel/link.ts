import { Raw } from '../call/json.ts';
import { fieldsOf, parsed } from './strict.ts';
import type { Value } from './strict.ts';

// value: the format of the hello, the first word a build reads of another's; a hello of another format is refused
// before anything else of it is read.
export const format = 3;

// value: the size of a challenge, in bytes drawn from the system's randomness.
export const challengeSize = 32;

// value: the one call of the link itself: it answers this build's description of one channel, so the side whose
// mark differs says where the two descriptions part.
export const describing = 'link.describe';

// value: what `link.describe` reads: the channel whose description is asked.
export type Describe = { readonly channel: string };

export function base64(held: Uint8Array): string {
    return Buffer.from(held).toString('base64');
}

// value: a document already written, as Go writes a `json.RawMessage`: compacted, and `null` when it holds nothing.
export function rawOf(written: string): null | Raw {
    return written === '' ? null : new Raw(written);
}

export function within<T>(what: string, read: () => T): T {
    try {
        return read();
    } catch (error) {
        const said = error instanceof Error ? error.message : String(error);
        throw new Error(`its ${what} does not read as one of format ${String(format)}: ${said}`, {
            cause: error,
        });
    }
}

// invariant: a document read strictly holds every word its type names and no other, and nothing after it.
export function strict(
    written: string,
    names: readonly string[],
    what: string,
): ReadonlyMap<string, Value> {
    return within(what, () => fieldsOf(parsed(written), names, what));
}
