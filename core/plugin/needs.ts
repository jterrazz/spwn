import { effect, object, optional, pattern, string } from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';

// value: the oldest version a plugin runs on of what another gives.
export type Needs = { readonly node?: string };

const version: Type<string> = string(
    pattern('^[0-9]+[.][0-9]+[.][0-9]+$', 'a whole version, three numbers such as `22.19.0`'),
);

export const needs: Type<Needs> = object(
    'a need',
    'The oldest version a plugin runs on of what another plugin gives.',
    {
        node: optional(
            version,
            'The oldest Node.js its command runs on, the one the `engines` of its own package names.',
            effect,
        ),
    },
);
