import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import {
    launchOf,
    macOf,
    macosShell,
    networkOf,
    permissionsOf,
    REACHED,
    reachedOf,
} from '../macos.ts';

describe('macos', () => {
    test('the permissions are read as window_permissions names them, and any other word is not read', () => {
        // Given - what the process read of macOS, with a word it does not know, and Touch ID with no sensor
        const said = {
            login: 'denied',
            notifications: 'maybe',
            'touch-id': 'unavailable',
        };

        // Then - each known word is kept, the rest not read, Local Network no read of macOS, and no shape none
        expect(permissionsOf(said)).toStrictEqual({
            login: 'denied',
            notifications: 'unread',
            'touch-id': 'unavailable',
        });
        expect(permissionsOf(undefined)).toBeUndefined();
        expect(permissionsOf('granted')).toBeUndefined();
    });

    test('the ask of Local Network is read in the words reach.rs says it in, and any other is not read', () => {
        // Given - the words the process says an ask in, as `native/src/reach.rs` declares them
        const native = readFileSync(
            new URL('../../../../../native/src/reach.rs', import.meta.url),
            'utf8',
        );
        const declared = Array.from(
            (
                /pub const SAID: \[&str; \d+\] = \[(?<words>[^\]]*)\]/u.exec(native)?.groups
                    ?.words ?? ''
            ).matchAll(/"(?<word>[^"]+)"/gu),
            (found) => found.groups?.word ?? '',
        );

        // Then - the window reads each as it is, and "unread" for any other answer
        expect(declared).toStrictEqual([...REACHED]);
        expect([...declared, 'granted', 7, undefined].map((said) => reachedOf(said))).toStrictEqual(
            ['allowed', 'not-yet', 'refused-or-unreachable', 'unread', 'unread', 'unread'],
        );
    });

    test('one ask of Local Network is in flight at a time, and what it found is kept as the last', async () => {
        // Given - a process whose ask waits for the owner's answer, and counts each one it is asked
        const waiting: ((found: 'allowed' | 'not-yet') => void)[] = [];
        let opened = 0;
        const network = networkOf(
            async () =>
                await new Promise((resolve) => {
                    waiting.push(resolve);
                }),
            () => {
                opened += 1;
            },
        );
        const before = network.last();

        // When - a press and a page ask while the first waits, the owner answers, then one more asks, and the pane opens
        const [press, page] = [network.reach(), network.reach()];
        waiting[0]?.('not-yet');
        const first = [await press, await page, network.last()];
        const again = network.reach();
        waiting[1]?.('allowed');
        const second = [await again, network.last()];
        network.open();

        // Then - untried before any; both heard the one ask; a later one asks anew; the pane opened once
        expect(before).toBe('untried');
        expect(first).toStrictEqual(['not-yet', 'not-yet', 'not-yet']);
        expect(second).toStrictEqual(['allowed', 'allowed']);
        expect([waiting.length, opened]).toStrictEqual([2, 1]);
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

    test("the name of the app is read beside its launch, Tauri's product name, and the shell says it (SPACES-3 read, finding 1)", () => {
        // Given - a launch of the app named Spwn Next, one of a name that is empty, and one of a name that is no text
        const answers = [
            { app: 'Spwn Next', dev: false, words: [] },
            { app: '', dev: false, words: [] },
            { app: 7, dev: false, words: [] },
        ];
        const work = { begin: () => undefined, settled: async () => {} };

        // When - each is read, and a shell is made for the app its process names
        const read = answers.map((said) => launchOf(said));
        const shell = macosShell(work, { app: 'Spwn Next' });

        // Then - a name is read when it is a text that says one, and the shell holds the one it was handed
        expect(read).toStrictEqual([
            { app: 'Spwn Next', dev: false, words: [] },
            { dev: false, words: [] },
            { dev: false, words: [] },
        ]);
        expect(shell.app).toBe('Spwn Next');
    });

    test('the version of the app is read beside its launch, and the shell says it', () => {
        // Given - a launch of version 1.0.0-beta.5, one of an empty version, and one of a version that is no text
        const answers = [
            { app: 'Spwn Next', dev: false, version: '1.0.0-beta.5', words: [] },
            { app: 'Spwn Next', dev: false, version: '', words: [] },
            { app: 'Spwn Next', dev: false, version: 5, words: [] },
        ];
        const work = { begin: () => undefined, settled: async () => {} };

        // When - each is read, and a shell is made for the version read
        const read = answers.map((said) => launchOf(said).version);
        const shell = macosShell(work, { app: 'Spwn Next', version: '1.0.0-beta.5' });

        // Then - a version is read when it is a text that says one, and the shell holds it
        expect(read).toStrictEqual(['1.0.0-beta.5', undefined, undefined]);
        expect(shell.version).toBe('1.0.0-beta.5');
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
        macosShell(work, { app: 'Spwn', home: '/Users/admin' }, store).keep(
            '{"page":"machine/overview"}',
        );
        const again = macosShell(work, { app: 'Spwn', home: '/Users/admin' }, store).kept();
        const other = macosShell(
            work,
            { app: 'Spwn', home: '/private/tmp/qa/home-open' },
            store,
        ).kept();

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

    test('this Mac carries the name macOS says of it, and a name that is no words is none (plan amendment 193 (3))', () => {
        // Given - the process answers a Mac with its name, with an empty one, and with one that is no text
        const answers = [
            { arm64: true, free: 1, name: 'Mac Mini' },
            { arm64: true, free: 1, name: '' },
            { arm64: true, free: 1, name: 7 },
        ];

        // Then - the name is kept as macOS said it, and left out where it is no words
        expect(answers.map((said) => macOf(said))).toStrictEqual([
            { chip: 'apple', free: 1, name: 'Mac Mini' },
            { chip: 'apple', free: 1 },
            { chip: 'apple', free: 1 },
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

    test('a previous successful check permits a fresh probe but never stores a grant', async () => {
        // Given - this home explicitly checked and the system allowed the datagram
        let checked = false;
        const memory = {
            asked: () => checked,
            remember: () => {
                checked = true;
            },
        };
        const launch = () =>
            networkOf(
                async () => 'allowed',
                () => undefined,
                memory,
            );
        const first = launch();
        expect(first.last()).toBe('untried');
        await first.reach();

        // Then - reopening requests a recheck, never an assumed success
        expect(launch().last()).toBe('not-yet');
    });
});
