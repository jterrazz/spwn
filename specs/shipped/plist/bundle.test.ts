import { existsSync, readFileSync } from 'node:fs';

import { bundled, sentence, stringOf } from './__setup__/plist.ts';

describe('bundle', () => {
    test('a built bundle carries the Local Network usage sentence of its template', () => {
        // Given - the Info.plist of the app build-next.sh built, which must be there
        expect(existsSync(bundled)).toBe(true);
        const plist = readFileSync(bundled, 'utf8');

        // Then - the sentence was merged into the bundle's own
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });
});
