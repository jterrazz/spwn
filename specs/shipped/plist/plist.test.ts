import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));

// value: the template Tauri merges into the bundle's own, and the bundle `build-next.sh` leaves, by their paths.
const template = `${tree}app/desktop/native/Info.plist`;
const bundled = `${tree}.artifacts/desktop/target/release/bundle/macos/Spwn Next.app/Contents/Info.plist`;

// value: the sentence macOS shows in the Local Network prompt of Spwn Next (plan amendment 131).
const sentence = 'Spwn Next connects to the machines it runs on this Mac.';

// value: the string a property list in XML holds under a key, none when it holds no such key.
function stringOf(plist: string, key: string): string | undefined {
    const escaped = key.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
    return new RegExp(`<key>${escaped}</key>\\s*<string>(?<value>[^<]*)</string>`, 'u').exec(plist)
        ?.groups?.value;
}

describe('plist', () => {
    test('the template of the app says why it reaches the local network', () => {
        // Given - the Info.plist template of the desktop app
        const plist = readFileSync(template, 'utf8');

        // Then - it holds the Local Network usage sentence, so macOS asks the owner instead of dropping every dial
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });
});

// value: the cases that read a bundle run on a Mac, where build-next.sh leaves one and its absence is a failure, and
// are skipped elsewhere, where no bundle is built.
const onAMac = process.platform === 'darwin' ? describe : describe.skip;

onAMac('plist, of a built bundle', () => {
    test('a built bundle carries the Local Network usage sentence of its template', () => {
        // Given - the Info.plist of the app build-next.sh built
        expect(existsSync(bundled)).toBe(true);
        const plist = readFileSync(bundled, 'utf8');

        // Then - the sentence was merged into the bundle's own
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });
});
