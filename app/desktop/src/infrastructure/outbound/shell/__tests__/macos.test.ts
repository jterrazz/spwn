import { describe, expect, test } from 'vitest';

import { launchOf, macOf, macosShell, permissionsOf } from '../macos.ts';

describe('macos', () => {
    test('the permissions are read as window_permissions names them, and any other word is not read', () => {
        // Given - what the process read of macOS, with a word it does not know and Local Network it cannot read
        const said = {
            login: 'denied',
            notifications: 'granted',
            'touch-id': 'maybe',
        };

        // Then - each known word is kept, and the rest says not read; an answer of no shape is none
        expect(permissionsOf(said)).toStrictEqual({
            'local-network': 'unread',
            login: 'denied',
            notifications: 'granted',
            'touch-id': 'unread',
        });
        expect(permissionsOf(undefined)).toBeUndefined();
        expect(permissionsOf('granted')).toBeUndefined();
    });

    test('a launch is read as window_asked names it, why its bundle starts no engine among it', () => {
        // Given - a build of development started with words, a release whose bundle lies under an open folder, and none
        const answers = [
            { dev: true, words: ['--page', 'machine/overview'] },
            { dev: false, unplaced: 'Move it.', words: [] },
            { dev: false, unplaced: '', words: [3] },
            undefined,
        ];

        // Then - each is read as the process said it, and nothing else
        expect(answers.map((said) => launchOf(said))).toStrictEqual([
            { dev: true, words: ['--page', 'machine/overview'] },
            { dev: false, unplaced: 'Move it.', words: [] },
            { dev: false, words: [] },
            { dev: false, words: [] },
        ]);
    });

    test('the HOME the process runs with is read beside its launch, and only as a path from the root', () => {
        // Given - a launch under a HOME, one under a HOME that is no path, and one that says none
        const answers = [
            { dev: false, home: '/private/tmp/qa/home-engine', words: [] },
            { dev: false, home: 'home', words: [] },
            { dev: false, home: 7, words: [] },
        ];

        // Then - the path from the root is read, and nothing else
        expect(answers.map((said) => launchOf(said))).toStrictEqual([
            { dev: false, home: '/private/tmp/qa/home-engine', words: [] },
            { dev: false, words: [] },
            { dev: false, words: [] },
        ]);
    });

    test('what the window keeps is kept apart for each HOME, so a run under another HOME starts as at first', () => {
        // Given - one store of the webview, shared by every run of the same user, and a work that runs nothing
        const texts = new Map<string, string>();
        const storage = {
            getItem: (key: string) => texts.get(key) ?? null,
            setItem: (key: string, value: string) => {
                texts.set(key, value);
            },
        };
        const store = () => storage;
        const work = { begin: () => undefined, settled: async () => {} };

        // When - a run under one HOME keeps its page, then runs under it and under another read what is kept
        macosShell(work, undefined, '/Users/admin', store).keep('{"page":"machine/overview"}');
        const again = macosShell(work, undefined, '/Users/admin', store).kept();
        const other = macosShell(work, undefined, '/private/tmp/qa/home-open', store).kept();

        // Then - the same HOME reads it back, another reads nothing
        expect([again, other]).toStrictEqual(['{"page":"machine/overview"}', undefined]);
    });

    test('this Mac is read from the chip and the bytes free, as window_mac names them', () => {
        // Given - the process answers an Apple silicon Mac, then an Intel Mac with a full disk
        const answers = [
            { arm64: true, free: 182_000_000_000 },
            { arm64: false, free: 0 },
        ];

        // Then - each is read as the process said it
        expect(answers.map((said) => macOf(said))).toStrictEqual([
            { chip: 'apple', free: 182_000_000_000 },
            { chip: 'other', free: 0 },
        ]);
    });

    test('an answer the shell cannot read is no Mac read', () => {
        // Given - a field renamed, a free count below zero, a free count in words, and no answer
        const answers = [
            { apple: true, free: 1 },
            { arm64: true, free: -1 },
            { arm64: true, free: '182' },
            undefined,
        ];

        // Then - none is read, so the Guide says Not read
        expect(answers.map((said) => macOf(said))).toStrictEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
    });
});
