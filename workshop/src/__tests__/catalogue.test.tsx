import { graphite } from '@jterrazz/design/themes/graphite';
import { describe, expect, test } from 'vitest';

import { index, stories } from '../catalogue';
import { themes } from '../themes';

describe('catalogue', () => {
    test.each(['light', 'dark'] as const)(
        'the %s inspector starts with the desktop palette',
        (mode) => {
            // Given - the roles used in the desktop
            const role = graphite[mode];
            // Then - the catalogue exposes those values before local overrides
            expect(themes[mode]).toMatchObject({
                font: role.type.sansFamily,
                mono: role.type.monoFamily,
                'f-page': role.type.page,
                canvas: role.surface.canvas,
                t1: role.text.primary,
                t3: role.text.tertiary,
                cpu: role.data.series1,
                memory: role.data.series2,
                disk: role.data.series3,
            });
        },
    );

    test('every public component has a discoverable story for that component', () => {
        // Given - the modules that the window actually imports
        const modules = import.meta.glob<Record<string, unknown>>(
            [
                '../../../packages/ui/components/package/contract/graphite.ts',
                '../../../apps/desktop/src/infrastructure/inbound/window/ui/*.tsx',
            ],
            { eager: true },
        );
        const components = Object.values(modules).flatMap((mod) =>
            Object.values(mod).filter((value) => typeof value === 'function'),
        );
        // Then - every value is exercised and its route is unambiguous
        expect(new Set(index.map((entry) => entry.id)).size).toBe(index.length);
        const uncovered = components.filter(
            (component) => stories.filter((row) => row.story.component === component).length !== 1,
        );
        expect(components.length).toBeGreaterThan(0);
        expect(uncovered).toStrictEqual([]);
    });

    test('uI stays independent of routes, engine, fixture data and the workshop', () => {
        // Given - all shared Graphite and product view modules
        const files = import.meta.glob<string>(
            [
                '../../../packages/ui/components/package/src/graphite/*.tsx',
                '../../../apps/desktop/src/infrastructure/inbound/window/ui/*.tsx',
            ],
            { query: '?raw', import: 'default', eager: true },
        );
        expect(Object.keys(files).length).toBeGreaterThan(10);
        // Then - dependencies only point to sibling presentations or React
        const violations: string[] = [];
        for (const [name, source] of Object.entries(files)) {
            for (const [, dependency] of source.matchAll(
                /(?:from\s+|import\s*\(?\s*)['"](?<dependency>[^'"]+)['"]/gu,
            )) {
                if (
                    dependency === undefined ||
                    !/^(?:react|@jterrazz\/design\/web|@spwn\/components\/graphite|\.\/[^/]+)$/u.test(
                        dependency,
                    )
                ) {
                    violations.push(name);
                }
            }
            if (/\b(?:usePage|useRead|localStorage|sessionStorage|fetch|invoke)\b/u.test(source)) {
                violations.push(name);
            }
        }
        expect(violations).toStrictEqual([]);
    });
});
