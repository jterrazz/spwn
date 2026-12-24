import { listed } from './__setup__/notices.ts';
import { fieldOf, read } from './__setup__/parts.ts';

const page = read('docs/concepts/licenses.md');

// value: every part of another person the page names with its version, as `ssh2 1.17.0`.
const named = [...page.matchAll(/`(?<name>[@\w/-]+) (?<version>\d[\w.+-]*)`/gu)].map(
    (one) => `${one.groups?.name ?? ''}@${one.groups?.version ?? ''}`,
);

// value: the parts the app carries the license of, and those of them no lockfile holds.
const credits = read('app/desktop/native/Credits.rtf');
const carried = listed(credits);
const loose = [
    `Bun ${read('.bun-version').trim()}`,
    'Geist and Geist Mono',
    'go-yaml 3.0.5',
    'Rust standard library',
];

const locks = ['app/desktop/native/Cargo.lock', 'native/door/Cargo.lock'];
const crates = locks.flatMap((lock) =>
    [...read(lock).matchAll(/^name = "(?<name>.+)"\nversion = "(?<version>.+)"$/gmu)].map(
        (one) => `${one.groups?.name ?? ''}@${one.groups?.version ?? ''}`,
    ),
);
const packages = [
    ...read('pnpm-lock.yaml').matchAll(/^ {2}'?(?<part>@?[^\s'@(]+@\d[^\s'(:]*)/gmu),
].map((one) => one.groups?.part ?? '');
const locked = new Set([...crates, ...packages]);

// value: what a program of the release is declared to need of other people.
const manifests = ['app/cli', 'app/desktop', 'app/engine', 'core', 'ui/components/package'];
const needed = [
    ...manifests.flatMap((folder) => {
        const needs: unknown = JSON.parse(read(`${folder}/package.json`));
        return Object.keys(fieldOf(needs, 'dependencies') ?? {});
    }),
    ...['app/desktop/native', 'native/door'].flatMap((folder) => {
        const table = read(`${folder}/Cargo.toml`).split(/^\[dependencies\]$/mu)[1] ?? '';
        const own = table.split(/^\[/mu)[0] ?? '';
        return [...own.matchAll(/^(?<name>[\w-]+) = /gmu)].map((one) => one.groups?.name ?? '');
    }),
].filter((name) => !name.startsWith('@spwn/'));

describe('licenses', () => {
    test('each part the page names stands in a lockfile at that version', () => {
        // Given - the parts the page names, and the versions the lockfiles hold

        // Then - none is of another version, so the page moves with them
        expect(named.length).toBeGreaterThan(200);
        expect(named.filter((part) => !locked.has(part))).toStrictEqual([]);
    });

    test('the app carries the license of each part the page names, and of no other', () => {
        // Given - the parts listed in the file macOS shows in the About window

        // Then - they are the page's, each with its text below the list, in a file the bundle takes
        expect([...new Set(carried)].toSorted()).toStrictEqual(
            [
                ...new Set([...loose, ...named.map((part) => part.replace(/@(?=\d)/u, ' '))]),
            ].toSorted(),
        );
        expect(carried.filter((part) => credits.split(part).length < 3)).toStrictEqual([]);
        const said = loose.flatMap((part) => part.split(/ (?=\d)/u));
        expect(said.filter((word) => !page.includes(word))).toStrictEqual([]);
        expect(read('app/desktop/native/tauri.conf.json')).toContain(
            '"Credits.rtf": "Credits.rtf"',
        );
    });

    test('each part a program of the release declares is on the page', () => {
        // Given - the dependencies of the programs and of the native code

        // Then - each is named with its license
        expect(needed).toContain('tauri');
        expect(needed).toContain('ssh2');
        expect(
            needed.filter((name) => !named.some((part) => part.startsWith(`${name}@`))),
        ).toStrictEqual([]);
    });
});
