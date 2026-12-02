import {
    atLeast,
    enumOf,
    list,
    nonEmpty,
    pattern,
    string,
    unique,
} from '../kernel/schema/schema.ts';

export const name = string(pattern('^[a-z][a-z0-9-]*$', 'lowercase letters, digits and dashes'));
export const filled = string(nonEmpty());

// value: a Library name: bare for a file of the owner, `@<source>/<name>` for one a source gives.
export const reference = string(
    pattern(
        '^(@[a-z][a-z0-9-]*/)?[a-z0-9][a-z0-9.-]*$',
        'a Library name, bare or `@<source>/<name>`',
    ),
);

export const way = enumOf(
    { says: 'the names asked of apt', value: 'apt' },
    { says: 'the cask asked of Homebrew', value: 'cask' },
    { says: 'the name asked of Bun', value: 'bun' },
    { says: 'a script, fetched or written here', value: 'script' },
    { says: 'the folders the system already holds the command in', value: 'path' },
);

// value: the need of an administrator's rights, as a manifest writes it.
export const sudo = { says: 'the rights of an administrator', value: 'sudo' } as const;
export const need = enumOf(sudo);

// value: what a plugin needs granted in the machine it is installed on, each a consent the system of the machine
// gives.
export const permission = enumOf(
    { says: 'drive the interface of the other apps', value: 'accessibility' },
    { says: 'see what the screen shows', value: 'screen-recording' },
    { says: 'read every file of the user', value: 'full-disk-access' },
);

export const names = list(name, unique());
export const references = list(reference, unique());
export const permissions = list(permission, unique());
export const needs = list(need, unique());
export const ways = list(way, unique());
export const texts = list(filled);
export const distinct = list(filled, unique());
export const some = list(filled, atLeast(1));
