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
});
