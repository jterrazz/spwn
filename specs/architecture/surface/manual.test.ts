import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { root } from './__setup__/emit.ts';
import { generatedManual } from './__setup__/manual.ts';

describe('manual', () => {
    afterEach(settled);

    test('every reference page is current and comes from the generator', () => {
        // Given - the pages derived from the declarations in this checkout
        const output = generatedManual();
        const pages = output.filter(({ path }) => path.startsWith('docs/reference/'));
        const folder = join(root, 'docs/reference');

        const schema = pages.find(({ path }) => path.endsWith('/schema-coverage.md'))?.text ?? '';

        // Then - a missing, stale or extra page names itself
        expect(schema).toContain('Declared without a consumer');
        expect(schema).toMatch(/\| `app.updates`[^\n]*\| `effect` +\|/u);
        expect(
            readdirSync(folder)
                .filter((name) => name.endsWith('.md'))
                .toSorted(),
        ).toStrictEqual(pages.map(({ path }) => path.slice('docs/reference/'.length)).toSorted());
        expect(
            pages
                .filter(({ path, text }) => readFileSync(join(root, path), 'utf8') !== text)
                .map(({ path }) => path),
        ).toStrictEqual([]);
    });
});
