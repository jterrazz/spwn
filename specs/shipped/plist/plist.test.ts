import { readFileSync } from 'node:fs';

import { sentence, stringOf, template } from './__setup__/plist.ts';

// value: the scripts that build a bundle, each with the name it builds the bundle under.
const BUILDS = [
    ['build-app.sh', '$SPWN_APP'],
    ['build-dev.sh', '$name'],
] as const;

describe('plist', () => {
    test('the template of the app says why it reaches the local network', () => {
        // Given - the Info.plist template of the desktop app
        const plist = readFileSync(template, 'utf8');

        // Then - it holds the Local Network usage sentence, so macOS asks the owner instead of dropping every dial
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });

    // invariant: every bundle a script builds, the build of development included, has macOS show the Local Network
    // invariant: prompt in its own name, said before it is signed (plan amendment 191, NEXT-NAMES read finding 5).
    test('each bundle a script builds says the Local Network prompt in its own name before it is signed', () => {
        // Given - the lines of each script that builds a bundle
        const said = BUILDS.map(([script, name]) => {
            const lines = readFileSync(
                template.replace('native/Info.plist', `specs/bench/${script}`),
                'utf8',
            ).split('\n');
            const named = lines.indexOf(
                `plutil -replace NSLocalNetworkUsageDescription -string "${name}\${sentence#Spwn}" "$app/Contents/Info.plist"`,
            );
            return (
                named !== -1 && named < lines.findIndex((line) => line.includes('make -s sign-app'))
            );
        });

        // Then - each says it, before its signature
        expect(said).toStrictEqual([true, true]);
    });
});
