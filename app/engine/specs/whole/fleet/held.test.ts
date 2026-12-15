import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the folders the proof reads: the store, the owner's target fleet and the Library's launch jobs.
const store = join(import.meta.dir, '../../../../../store');
const fleet = join(import.meta.dir, '__fixtures__/v7/studio-fleet');
const library = join(import.meta.dir, 'target/library');

// value: what owes a setting only root can write: an admin step the owner is asked for, never at night.
const rootEffect =
    'a root effect: an admin step through the root port (ADR-011, repo ADR-035), not built yet';

// value: the names of the store his repo and the jobs name that this build does not hold yet, each with what owes it:
// a setting the core does not apply yet, a check no read can take yet, an app of the App Store, or an app no package
// manager carries and whose maker publishes no script to install it (DECISIONS of 2026-12-14, ruling 1).
const owed: ReadonlyMap<string, string> = new Map([
    ['compressor', 'L6: an app of the App Store'],
    [
        'disk-encrypted',
        'no way yet: a check read on the host, and a check is read on its machine alone',
    ],
    ['encrypted-dns', rootEffect],
    ['final-cut-pro', 'L6: an app of the App Store'],
    ['firewall', rootEffect],
    ['logic-pro', 'L6: an app of the App Store'],
    ['never-sleeps', rootEffect],
    ['pipifier', 'L6: an app of the App Store'],
    ['raindrop', 'L6: an app of the App Store'],
    ['restart-after-power-cut', rootEffect],
    ['rex', 'no way: no package manager carries it, and its maker publishes no script'],
    ['spotlight-exclude', rootEffect],
    ['tailscale-cli', 'no way: a launcher of the App Store app, a file of macOS alone'],
    ['tart', 'no way: Homebrew carries it in its makers’ tap alone, and they publish no script'],
    ['tart-launcher', 'no way: the launcher of tart'],
]);

// value: every file of a folder and below it whose name ends in `.yaml`, by its path.
function yamlsIn(folder: string): readonly string[] {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && file.name.endsWith('.yaml'))
        .map((file) => join(file.parentPath, file.name));
}

// value: every name of the store a file of the folder writes, `'@spwn/<name>'`, once each, by its bare name.
function namedIn(folder: string): readonly string[] {
    const names = yamlsIn(folder).flatMap((path) =>
        [...readFileSync(path, 'utf8').matchAll(/'@spwn\/(?<name>[a-z0-9.-]+)'/gu)].map(
            (found) => found.groups?.name ?? '',
        ),
    );
    return [...new Set(names)].toSorted();
}

// value: whether the store holds a file of that name in one of its kinds.
function heldByStore(name: string): boolean {
    return ['images', 'packs', 'plugins', 'templates'].some((kind) =>
        existsSync(join(store, kind, `${name}.yaml`)),
    );
}

describe('held', () => {
    // invariant: every name of the store the owner's target fleet and the Library's five launch jobs write is a file of
    // the store, or one a later lot owes by name (RECONCILED part 5, row L9): a name of his repo or of a job that
    // nothing holds and nothing owes fails here, before any target is judged.
    test("every name of the store his repo and the Library's jobs write is held by the store, or owed by a named lot", () => {
        // Given - the names of the store the target fleet and the launch jobs write
        const named = [...new Set([...namedIn(fleet), ...namedIn(library)])].toSorted();

        // When - each is looked for in the store, and in the list of what is owed
        const neither = named.filter((name) => !heldByStore(name) && !owed.has(name));

        // Then - none is missing from both
        expect(neither).toStrictEqual([]);
    });

    // invariant: an owed name is one his repo or a job writes and the store does not hold: a name owed that a file of
    // the store now holds, or that nothing writes, is taken off the list.
    test('every name owed is written by his repo or a job, and held by no file of the store', () => {
        // Given - the names his repo and the jobs write
        const named = new Set([...namedIn(fleet), ...namedIn(library)]);

        // When - each owed name is held to them and to the store
        const stale = [...owed.keys()].filter((name) => !named.has(name) || heldByStore(name));

        // Then - none is stale
        expect(stale).toStrictEqual([]);
    });
});
