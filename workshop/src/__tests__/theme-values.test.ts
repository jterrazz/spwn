import { describe, expect, test } from 'vitest';

import { themeValues } from '../theme-values';

describe('theme-values', () => {
    test('night inherits common roles and replaces only its overrides', () => {
        // Given - both root blocks and one unrelated rule
        const css = `html:root { --ink: blue; --radius: 8px; }
            html:root[data-appearance='night'] { --ink: white; }
            button { --ink: red; }`;
        // When - either host reads the desktop CSS
        const palette = themeValues(css);
        // Then - each mode receives the effective desktop values
        expect(palette).toStrictEqual({
            light: { ink: 'blue', radius: '8px' },
            dark: { ink: 'white', radius: '8px' },
        });
    });

    test('a broken role cannot silently use a stale fallback', () => {
        // Given - the palette references a role that no longer exists
        const css = `html:root { --ink: var(--jd-color-removed, blue); }
            html:root[data-appearance='night'] { --ink: white; }`;
        // Then - the error names the missing role
        expect(() => themeValues(css)).toThrow('Unknown Graphite role --jd-color-removed');
    });

    test('a missing mode stops the review', () => {
        // Given - a theme that only describes the day
        const css = 'html:root { --ink: blue; }';
        // Then - the inspector cannot mistake it for a complete catalogue
        expect(() => themeValues(css)).toThrow('Expected day and night tokens in float.css.');
    });
});
