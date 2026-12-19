import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the folder of the store's images.
const folder = join(import.meta.dirname, '../../../images');

// value: a base of a registry named by its digest alone.
const pinned = /^[a-z0-9.-]+(?:\/[a-z0-9._-]+)+@sha256:[0-9a-f]{64}$/u;

// value: the base each image of the store says it starts from, by its file; none for an image this build fetches.
function bases(): ReadonlyMap<string, string> {
    const said = new Map<string, string>();
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.yaml'))) {
        const line = readFileSync(join(folder, file), 'utf8')
            .split('\n')
            .find((one) => one.startsWith('from:'));
        if (line !== undefined) {
            said.set(file, line.slice('from:'.length).trim());
        }
    }
    return said;
}

describe('pinned', () => {
    // invariant: an image of the store that starts from a base of a registry names it by its digest, never by a tag a
    // registry may move, so the first Linux machine is built from the very base the store was proved with (plan
    // amendment 112, SMOKE-REAL's F4).
    test('every image of the store that starts from a base names it by its digest, Ubuntu 24.04 among them', () => {
        // Given - the base each image of the store starts from
        const said = bases();

        // When - each is read against a base named by its digest
        const unpinned = [...said].filter(([, base]) => !pinned.test(base));

        // Then - none is named by a tag, and Ubuntu 24.04 starts from its digest
        expect(unpinned).toStrictEqual([]);
        expect(said.get('ubuntu-24.04.yaml')).toBe(
            'ghcr.io/cirruslabs/ubuntu@sha256:acb335175e2af99d50a57d57d18e1369a90edff3e7e6badb097b5e84cfe3acd8',
        );
    });

    // invariant: an image of the store that names no base is one this build fetches, pinned by its digest in the
    // engine, and its file says what that base holds and cooks nothing in it: the macOS base has the Command Line Tools
    // alone, and Xcode is the Xcode image's (MACHINEFILES MF-7).
    test('the images of the store that name no base are the two macOS images, the base without Xcode and the Xcode image with Xcode 27.2', () => {
        // Given - the images of the store, and the base each says it starts from
        const said = bases();
        const files = readdirSync(folder).filter((name) => name.endsWith('.yaml'));

        // When - the ones that name no base are read
        const unbased = files.filter((file) => !said.has(file)).toSorted();
        const read = unbased.map((file) => {
            const lines = readFileSync(join(folder, file), 'utf8').split('\n');
            return [
                file,
                lines.find((one) => one.startsWith('summary:')),
                lines.find((one) => one.startsWith('cooked:')),
            ];
        });

        // Then - macos says no Xcode, macos-xcode says Xcode 27.2, and neither cooks anything
        expect(read).toStrictEqual([
            ['macos-xcode.yaml', "summary: 'macOS · arm64 · with Xcode 27.2.'", 'cooked: []'],
            [
                'macos.yaml',
                "summary: 'macOS · arm64 · bare, the Command Line Tools alone.'",
                'cooked: []',
            ],
        ]);
    });
});
