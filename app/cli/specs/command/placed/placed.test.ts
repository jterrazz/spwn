import { describe, expect, test } from 'vitest';

import { libraryName } from '@spwn/core';

import { placing } from '../../../application/command/placed.ts';

describe('placed', () => {
    // invariant: a path the owner types is sent absolute, from the folder he stands in and his home, so the engine
    // reads the file he named (E2E-FIX-A #1); a Library name, a place of a machine, an absolute path and nothing are
    // sent as typed.
    test.each([
        ['Machinefile', '/u/p/Machinefile'],
        ['./Machinefile', '/u/p/Machinefile'],
        ['../x/dev.yaml', '/u/x/dev.yaml'],
        ['machines/dev.yaml', '/u/p/machines/dev.yaml'],
        ['~/imp/machinefile.yaml', '/home/o/imp/machinefile.yaml'],
        ['~', '/home/o'],
        ['/etc/Machinefile', '/etc/Machinefile'],
        ['@spwn/base', '@spwn/base'],
        ['laptop', 'laptop'],
        ['dev:/tmp/x', 'dev:/tmp/x'],
        ['', ''],
    ])('%s is sent as %s', (typed, sent) => {
        // Given - the owner in /u/p, his home /home/o
        const place = placing('/u/p', '/home/o', libraryName);

        // When - the word is placed
        const placed = place(typed);

        // Then - it is the path he meant
        expect(placed).toBe(sent);
    });

    test('with no home, ~ is sent as typed', () => {
        // Given - no home
        const place = placing('/u/p', undefined, libraryName);

        // When - ~/x is placed
        const placed = place('~/x');

        // Then - it is kept
        expect(placed).toBe('~/x');
    });
});
