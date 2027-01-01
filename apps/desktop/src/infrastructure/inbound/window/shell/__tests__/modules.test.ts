import { describe, expect, test } from 'vitest';

import { parsed } from '../../../../../application/routes/route.ts';
import type { Page } from '../../../../../application/routes/route.ts';
import type { PageModule } from '../modules.ts';
import { pageOf, registered } from '../modules.ts';

// value: one address of each page a route names, by its page, so a page the routes gain is a type error here first.
const ADDRESSES: Readonly<Record<Page, string>> = {
    build: '#/build',
    compose: '#/compose',
    devices: '#/devices',
    extension: '#/extensions/awake',
    extensions: '#/extensions',
    health: '#/overview/health',
    images: '#/library/images',
    journal: '#/journal',
    library: '#/library/gallery',
    machine: '#/machine/mac-mini/overview',
    machinefile: '#/library/webdev',
    machines: '#/machines',
    overview: '#/overview',
    rules: '#/overview/rules',
    settings: '#/settings',
};

const PAGES = registered(
    import.meta.glob<PageModule>('../../pages/*/page.tsx', { eager: true, import: 'module' }),
);

describe('modules', () => {
    test('takes each module a glob found, in the order of its file', () => {
        // Given - two page files found out of order
        const globbed = {
            './pages/machines/page.tsx': 'machines',
            './pages/library/page.tsx': 'library',
        };

        // Then - the library comes first, each module once
        expect(registered(globbed)).toStrictEqual(['library', 'machines']);
    });

    test.each(Object.entries(ADDRESSES))('the route %s has a page that draws it', (page, at) => {
        // Given - the route its address reads
        const { route } = parsed(at);

        // Then - it is the route of that page, and one page of the window draws it
        expect(route.page).toBe(page);
        expect(pageOf(PAGES, route)?.routes).toContain(page);
    });
});
