import { existsSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { real } from '../../../src/index.ts';

const searchList = (): string =>
    Bun.spawnSync(['/usr/bin/security', 'list-keychains', '-d', 'user']).stdout.toString();

// invariant: a test that declares the macOS contract tier gets a folder of its own, a keychain file that is never in
// the search list, and a launchd label under the run's token; the next test finds none of them.
let taken = '';

real.describe('contract', { on: ['macos'] }, (box) => {
    test('a keychain stays out of the search list and the label carries the run token', () => {
        // Given - a folder, a keychain file and a label from the contract
        taken = box.folder('held');
        const keychain = box.keychain();

        // Then - the folder is the contract's own, the keychain is a file nobody searches, the label has the token
        expect(basename(dirname(taken))).toMatch(/^spwn-m-/u);
        expect(existsSync(keychain)).toBe(true);
        expect(searchList()).not.toContain(keychain);
        expect(box.label()).toMatch(/^com\.spwn\.test\.[0-9]+\.[0-9]+$/u);
    });

    test('what the previous test took is removed once it ended', () => {
        // Given - the folder the previous test took

        // Then - it is gone
        expect(taken).not.toBe('');
        expect(existsSync(taken)).toBe(false);
    });
});
