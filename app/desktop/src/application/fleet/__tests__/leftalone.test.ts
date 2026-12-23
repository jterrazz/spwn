import { describe, expect, test } from 'vitest';

import { leftOnRow, saidLeft, together } from '../leftalone.ts';

const app = (title: string) => ({ plugin: `@spwn/${title.toLowerCase()}`, title });

describe('leftalone', () => {
    test.each([
        ['an update leaves it: the installed copy changed', 'Changed by hand, Spwn leaves it'],
        [
            'an update leaves it: no receipt, so Spwn does not know who installed it',
            'No record of who installed it, Spwn leaves it',
        ],
        ['an update leaves it: a reason of a newer engine', 'Spwn leaves it'],
        ['its version differs', undefined],
        [undefined, undefined],
    ])('a row whose engine says %s reads %s', (why, said) => {
        // Given - why the engine says a row is as it is
        // Then - only one an update leaves is said to be left
        expect(leftOnRow(why)).toBe(said);
    });

    test('apps left for one reason share a sentence, and one with no reason is still said', () => {
        // Given - two apps changed by hand and one the engine says nothing of
        const said = ['git, jq: left git jq, the installed copies changed'];

        // Then - each is named once
        expect(saidLeft([app('Git'), app('Zed'), app('jq')], said)).toBe(
            'Git and jq were left: changed by hand. Zed was left as before.',
        );
        expect(together(['a', 'b', 'c', 'd'].map(app))).toBe('4 apps');
    });
});
