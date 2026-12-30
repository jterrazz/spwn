import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { wayOutOf } from '../images.tsx';
import { openOf } from '../named.ts';

describe('named', () => {
    test('an image to build again says its name will be asked only when Spwn cannot be sure it made it', () => {
        // Given - an image still open to the public password, of which no identity was kept
        const way = { act: 'again' as const, image: 'dev' };
        const open = { name: 'dev', size: UNSERVED, system: '', usedBy: UNSERVED, way };

        // When - it is offered its way out
        const unsure = wayOutOf({ ...open, state: 'here', unproved: true })?.words;

        // Then - it names the question, which one Spwn made never does
        expect(unsure).toContain('It asks you to type its name first.');
        expect(openOf({})).not.toContain('type its name');
    });
});
