import { describe, expect, test } from 'vitest';

import { runningOf } from '../quitting.ts';

describe('quitting', () => {
    test('the acts a quit waits for are said in words, and a payload that is no list says none', () => {
        // Given - the labels the process tells, one of them the name of a call
        const said = [['machines.stop web', 'Making lab'], ['web', 1], 'web'].map(runningOf);

        // Then - each act is a word, and no name of a call is left
        expect(said).toStrictEqual([['Stopping web', 'Making lab'], [], []]);
    });
});
