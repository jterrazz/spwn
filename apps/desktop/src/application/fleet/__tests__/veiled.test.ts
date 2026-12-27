import { describe, expect, test } from 'vitest';

import { DOTS, veiled } from '../veiled.ts';

const SECRET = String.raw`a"b'c$d\e`;

describe('veiled', () => {
    test.each([
        ['as it is', SECRET],
        ['as JSON', String.raw`a\"b'c$d\\e`],
        ['between single quotes', String.raw`a"b'\''c$d\e`],
        ['between double quotes', String.raw`a\"b'c\$d\\e`],
    ])('a hidden value written %s is said nowhere', (_, written) => {
        // Given - a sentence that repeats the value twice
        // Then - neither is read, and no piece of one is left
        expect(veiled(`Set endpoint to "${written}", then "${written}"?`, SECRET)).toBe(
            `Set endpoint to "${DOTS}", then "${DOTS}"?`,
        );
    });
});
