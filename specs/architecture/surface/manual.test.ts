import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';
import { load } from '../__setup__/tree.ts';
import { schemaPage } from './__setup__/catalogue.ts';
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

    test('a page whose proofs did not hold is not made: the refusal says which page, and what to run', () => {
        // Given - the tree of this checkout, its effects run on systems that show none of them, as an old door does
        const tree = { ...load(filesOnDisk(root)), effects: () => '' };

        // When - the page is asked for
        const page = () => schemaPage(tree);

        // Then - none is made, so the one the tree holds stays as it was
        expect(page).toThrow(
            /^docs\/reference\/schema-coverage\.md is left as it was: \d+ of the proofs it is made from did not hold\. Run `make door`, then `make generate`; if they still fail, `make test` names each\. The first: packages\/core\/plugin\//u,
        );
    });
});
