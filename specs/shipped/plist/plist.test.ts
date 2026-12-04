import { readFileSync } from 'node:fs';

import { sentence, stringOf, template } from './__setup__/plist.ts';

describe('plist', () => {
    test('the template of the app says why it reaches the local network', () => {
        // Given - the Info.plist template of the desktop app
        const plist = readFileSync(template, 'utf8');

        // Then - it holds the Local Network usage sentence, so macOS asks the owner instead of dropping every dial
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });
});
