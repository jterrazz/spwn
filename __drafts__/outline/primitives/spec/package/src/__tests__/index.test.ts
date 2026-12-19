import { describe, expect, test } from 'vitest';

import { check } from '../index.ts';

describe('check', () => {
    test('a folder of specifications with its runner has no finding', () => {
        // Given - a folder that holds a specification and the runner named for it
        const folders = [{ files: ['help.spec.yaml', 'cli.specification.ts'], name: 'cli' }];

        // Then - nothing is found
        expect(check(folders)).toStrictEqual([]);
    });

    test('a folder of specifications with no runner is found, with its repair', () => {
        // Given - a folder that holds a specification and nothing to run it
        const folders = [{ files: ['help.spec.yaml'], name: 'cli' }];

        // Then - the rule is named and the repair says which file to add
        expect(check(folders)).toStrictEqual([
            {
                folder: 'cli',
                repair: 'add cli/cli.specification.ts, the runner of its specifications',
                rule: 'a-specification-folder-has-its-runner',
            },
        ]);
    });

    test('a folder that holds no specification needs no runner', () => {
        // Given - a folder of shared helpers
        const folders = [{ files: ['paths.ts'], name: 'shared' }];

        // Then - nothing is found
        expect(check(folders)).toStrictEqual([]);
    });
});
