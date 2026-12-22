import { describe, expect, test } from 'vitest';

import { changesSaid } from '../changed.ts';

const named = (about: string): string => about.replace('@spwn/', '');
const row = (kind: string, about: string, says = `${kind} ${about}`) => ({ kind, about, says });

describe('changed', () => {
    test('one edited plugin is one thing, however many rows it gives', () => {
        // Given - the two rows of one edit, and another plugin at another version
        const said = changesSaid(
            [row('command', '@spwn/uv'), row('source', '@spwn/uv'), row('version', '@spwn/git')],
            named,
        );

        // Then - each is said once
        expect(said).toStrictEqual(['uv was edited since.', 'git is at another version.']);
    });

    test('a kind this window does not know keeps the sentence of the engine', () => {
        // Given - a newer kind beside a known one
        const said = changesSaid([row('later', '', 'a new thing'), row('added', 'jq')], named);

        // Then - nothing is dropped
        expect(said).toStrictEqual(['a new thing', 'jq was not on the list.']);
    });

    test('an engine that says no kind leaves the count to the page', () => {
        // Given - a sentence alone
        const said = changesSaid([row('', '', 'plugins: x')], named);

        // Then - no name is made up
        expect(said).toStrictEqual([]);
    });
});
