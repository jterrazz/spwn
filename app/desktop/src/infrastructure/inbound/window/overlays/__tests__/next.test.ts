import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../outbound/engine/fleet/documents.ts';
import { needing } from '../next.ts';

describe('next', () => {
    test.each([
        ['Clock check needs a look.', ['clock-synced']],
        ['Browser check needs a look.', ['browser-ready']],
        ['2 checks need a look.', ['clock-synced', 'browser-ready']],
        ['their-own needs a look.', ['their-own']],
        ['Another check needs a look.', []],
    ])('what else needs its owner is said as « %s »', (said, names) => {
        // Given - a Library that titles one of the two checks, the other titled here
        const files = [{ name: '@spwn/clock-synced', summary: 'The clock.', title: 'Clock check' }];
        const library = libraryOf({
            sources: [{ source: 'spwn', kinds: [{ kind: 'plugin', files }] }],
        });

        // Then - by its title, by the window's own title without one, and several by their count
        expect(needing(names, library ?? [])).toBe(said);
    });
});
