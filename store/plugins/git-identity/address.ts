import { Cursor } from './cursor.ts';
import { phrase } from './phrase.ts';

// value: what the address of a line of mail says, as Go's `net/mail` reads `Name <address>`: the name, the display
// words of the phrase before the brackets with its quoted strings opened and its encoded words decoded, and the address
// between them. Only the form with brackets is read, since an identity needs a name; anything else is undefined.
export function parseAddress(text: string): readonly [name: string, address: string] | undefined {
    const cursor = new Cursor(text);
    const name = phrase(cursor);
    if (name === undefined || !cursor.blank() || !cursor.take('<')) {
        return undefined;
    }
    const spec = cursor.spec();
    if (spec === undefined || !cursor.take('>') || !cursor.blank() || !cursor.done()) {
        return undefined;
    }
    return [name, spec];
}
