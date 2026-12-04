import { existsSync, readFileSync } from 'node:fs';

import { bundled, demoSaid, everySaid, program, sentence, stringOf } from './__setup__/plist.ts';

describe('bundle', () => {
    test('a built bundle carries the Local Network usage sentence of its template', () => {
        // Given - the Info.plist of the app build-next.sh built, which must be there
        expect(existsSync(bundled)).toBe(true);
        const plist = readFileSync(bundled, 'utf8');

        // Then - the sentence was merged into the bundle's own
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });

    test('the bundle installed as Spwn Next is a release: its window holds no demo, so it draws the engine', () => {
        // Given - the program of the app build-next.sh built, the page it serves held in it as written
        expect(existsSync(program)).toBe(true);
        const held = readFileSync(program).toString('latin1');

        // Then - it holds the window every build draws, and not one sentence of the demo (the owner's first try,
        // 2026-12-04: the installed app drew the demo on both Macs)
        expect(held).toContain(everySaid);
        expect(held).not.toContain(demoSaid);
    });
});
