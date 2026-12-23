import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { gauge, MEMORY_HIGH } from '../load.ts';

describe('load', () => {
    test.each([
        [undefined, undefined],
        [0.02, `0.1 / 8${NB}GB`],
        [0.42, `0.4 / 8${NB}GB`],
        [3.7, `4 / 8${NB}GB`],
    ])('a memory of %s GB in use reads %s, and never 0', (used, said) => {
        // Given - what a machine of 8 GB was measured at, or that nothing measured it
        // Then - its own words, or none at all
        expect(gauge(used, 8, MEMORY_HIGH)?.text).toBe(said);
    });
});
