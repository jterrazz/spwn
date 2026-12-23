import {
    atLeast,
    enumOf,
    list,
    nonEmpty,
    pattern,
    string,
    unique,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';

export const name: Type<string> = string(
    pattern('^[a-z][a-z0-9-]*$', 'lowercase letters, digits and dashes'),
);
export const filled: Type<string> = string(nonEmpty());

// value: a Library name: bare for a file of the owner, `@<source>/<name>` for one a source gives.
export const reference: Type<string> = string(
    pattern(
        '^(@[a-z][a-z0-9-]*/)?[a-z0-9][a-z0-9.-]*$',
        'a Library name, bare or `@<source>/<name>`',
    ),
);

// value: what a plugin needs granted in the machine it is installed on, each a consent the system of the machine
// gives.
export type Permission =
    | 'accessibility'
    | 'full-disk-access'
    | 'remote-desktop'
    | 'screen-recording';
export const permission: Type<Permission> = enumOf(
    { says: 'drive the interface of the other apps', value: 'accessibility' },
    { says: 'see what the screen shows', value: 'screen-recording' },
    { says: 'read every file of the user', value: 'full-disk-access' },
    { says: 'show the screen with no one at it', value: 'remote-desktop' },
);

export const names: Type<readonly string[]> = list(name, unique());
export const references: Type<readonly string[]> = list(reference, unique());
export const permissions: Type<readonly Permission[]> = list(permission, unique());
export const texts: Type<readonly string[]> = list(filled);
export const distinct: Type<readonly string[]> = list(filled, unique());
export const some: Type<readonly string[]> = list(filled, atLeast(1));
