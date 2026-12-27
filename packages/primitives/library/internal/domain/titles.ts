import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import { kinds } from './kind.ts';

type Named = Readonly<Record<string, string>>;

// value: the human names of what ships: of each entry, by its path in its source, `plugins/gh`, and of the checks of a
// plugin whose name is not its own, by the name of that plugin.
export type Titles = {
    readonly checks: ReadonlyMap<string, Named>;
    readonly entries: ReadonlyMap<string, string>;
};

function named(at: string, title: Plain): string {
    if (typeof title !== 'string' || title.trim() === '') {
        throw new TypeError(`the title of ${at} must be a text`);
    }
    return title;
}

// value: the names of the checks of one plugin, by their short ones.
function checksOf(at: string, held: Plain): Named {
    if (!(held instanceof Map)) {
        throw new TypeError(`the titles of ${at} must be a mapping of its checks`);
    }
    const each: ReadonlyMap<string, Plain> = held;
    return Object.fromEntries(
        [...each].map(([check, title]) => [check, named(`${at}/${check}`, title)] as const),
    );
}

// invariant: the names are a mapping of folders of the Library, each a mapping of an entry to the text a person reads,
// and one of `checks`, each plugin a mapping of its checks to theirs; anything else refuses the whole file, so a name is
// never dropped in silence.
export function titlesOf(written: string): Titles {
    const document = plain(new TextEncoder().encode(written));
    if (!(document instanceof Map)) {
        throw new TypeError('the titles of the store must be a mapping');
    }
    const checks = new Map<string, Named>();
    const entries = new Map<string, string>();
    for (const [folder, held] of document) {
        const known = folder === 'checks' || kinds.some((kind) => kind.folder === folder);
        if (!known || !(held instanceof Map)) {
            throw new TypeError('the titles of the store are written under the folder of a kind');
        }
        const each: ReadonlyMap<string, Plain> = held;
        for (const [base, title] of each) {
            const at = `${folder}/${base}`;
            if (folder === 'checks') {
                checks.set(base, checksOf(at, title));
            } else {
                entries.set(at, named(at, title));
            }
        }
    }
    return { checks, entries };
}
