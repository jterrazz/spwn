import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const store = join(import.meta.dirname, '../../../machines');

// value: what the store hands a machine: its files, its own proofs left out.
const handed = ['machinefiles', 'packs', 'plugins'].flatMap((folder) =>
    readdirSync(join(store, folder), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name)),
);

describe('browsers', () => {
    // invariant: the one browser proved in a real Ubuntu for a job is Chromium (`make store-installs`), so no file of
    // the store promises or brings another engine.
    test('no file of the store names WebKit or Firefox', () => {
        // Given - every file the store hands a machine
        expect(handed.length).toBeGreaterThan(100);

        // When - each is read for another engine
        const others = handed.filter((file) => /webkit|firefox/iu.test(readFileSync(file, 'utf8')));

        // Then - none names one
        expect(others).toStrictEqual([]);
    });
});
