import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the folders the proof reads: the store, the owner's target fleet and the Library's launch jobs.
const store = join(import.meta.dir, '../../../../../store');
const fleet = join(import.meta.dir, '__fixtures__/target/harbour-fleet');
const library = join(import.meta.dir, 'target/library');

// value: the names of the store his repo and the jobs name that this build does not hold yet, each with what owes it:
// a setting the core does not apply yet, a check no read can take yet, or an app no package manager carries and whose maker
// publishes no script to install it (DECISIONS of 2026-12-14, ruling 1). An app or a program of the same name seen on
// a machine settles none of them: what is owed is a way to install or to read it.
const owed: ReadonlyMap<string, string> = new Map([
    [
        'disk-encrypted',
        'no way yet: a check read on the host, and a check is read on its machine alone',
    ],
    [
        'encrypted-dns',
        'no way yet: a configuration profile, which its owner installs by hand in System Settings; a profile not seen says nothing of the DNS in use, which stays unknown',
    ],
    [
        'rex',
        'no way: no package manager carries it, and its maker publishes no script; an app put there by hand has no manager to update or remove it',
    ],
    [
        'spotlight-exclude',
        "no way yet: Spotlight's own file, which macOS opens only to a program granted Full Disk Access; a read it denies is unknown, never an empty list",
    ],
    [
        'tailscale-cli',
        'no way: a launcher on the PATH for the program inside the App Store app; the app alone does not put it there',
    ],
    [
        'tart',
        'no way: Homebrew carries it in its makers’ tap alone, and they publish no script; the copy Spwn carries for itself is not the owner’s',
    ],
    [
        'tart-launcher',
        'no way: the launcher on the PATH for a tart installed outside a manager; the copy Spwn carries gives none',
    ],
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
