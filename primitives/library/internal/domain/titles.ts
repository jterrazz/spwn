import { plain } from '@spwn/core/kernel/schema/schema';

import { kinds } from './kind.ts';

// value: the human names of what ships, by the path of each entry in its source, `plugins/gh`.
export type Titles = ReadonlyMap<string, string>;

// invariant: the names are a mapping of folders of the Library, each a mapping of an entry to the text a person reads;
// anything else refuses the whole file, so a name is never dropped in silence.
export function titlesOf(written: string): Titles {
    const document = plain(new TextEncoder().encode(written));
    if (!(document instanceof Map)) {
        throw new TypeError('the titles of the store must be a mapping');
    }
    const titles = new Map<string, string>();
    for (const [folder, entries] of document) {
        if (!kinds.some((kind) => kind.folder === folder) || !(entries instanceof Map)) {
            throw new TypeError('the titles of the store are written under the folder of a kind');
        }
        for (const [base, title] of entries) {
            if (typeof title !== 'string' || title.trim() === '') {
                throw new TypeError(`the title of ${folder}/${base} must be a text`);
            }
            titles.set(`${folder}/${base}`, title);
        }
    }
    return titles;
}
