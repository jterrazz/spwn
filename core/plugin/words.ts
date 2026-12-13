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

// value: the need of an administrator's rights, as a manifest writes it.
export const sudo = { says: 'the rights of an administrator', value: 'sudo' } as const;
export const need: Type<'sudo'> = enumOf(sudo);

// value: what a plugin needs granted in the machine it is installed on, each a consent the system of the machine
// gives.
export const permission: Type<'accessibility' | 'full-disk-access' | 'screen-recording'> = enumOf(
    { says: 'drive the interface of the other apps', value: 'accessibility' },
    { says: 'see what the screen shows', value: 'screen-recording' },
    { says: 'read every file of the user', value: 'full-disk-access' },
);

export const names: Type<readonly string[]> = list(name, unique());
export const references: Type<readonly string[]> = list(reference, unique());
export const permissions: Type<
    readonly ('accessibility' | 'full-disk-access' | 'screen-recording')[]
> = list(permission, unique());
export const needs: Type<readonly 'sudo'[]> = list(need, unique());
export const texts: Type<readonly string[]> = list(filled);
export const distinct: Type<readonly string[]> = list(filled, unique());
export const some: Type<readonly string[]> = list(filled, atLeast(1));
