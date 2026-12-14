import { describe, expect, test } from 'vitest';

import { registered } from '../modules.ts';

describe('modules', () => {
    test('takes each module a glob found, in the order of its file', () => {
        // Given - two page files found out of order
        const globbed = {
            './pages/machines/page.tsx': { module: 'machines' },
            './pages/library/page.tsx': { module: 'library' },
        };

        // Then - the library comes first, each module once
        expect(registered(globbed)).toStrictEqual(['library', 'machines']);
    });
});
