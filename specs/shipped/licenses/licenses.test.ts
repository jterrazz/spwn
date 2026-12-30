import { listed } from './__setup__/notices.ts';
import { fieldOf, inside, locked, read, shipped, within } from './__setup__/parts.ts';

const page = read('docs/concepts/licenses.md');

// value: the part of the page on what Bun holds, whose versions are Bun's own and in no lockfile of Spwn.
const [before = '', rest = ''] = page.split('## Inside Bun\n');
const [ofBun = ''] = rest.split('\n## ');
const ours = before + rest.slice(ofBun.length);

// value: every part of another person the page names with its version, as `ssh2 1.17.0`.
const named = [...ours.matchAll(/`(?<name>[@\w/-]+) (?<version>\d[\w.+-]*)`/gu)].map(
    (one) => `${one.groups?.name ?? ''} ${one.groups?.version ?? ''}`,
);

// value: the parts the app carries the license of, and those of them no lockfile holds.
const credits = read('apps/desktop/native/Credits.rtf');
const carried = listed(credits);
const loose = [
    `Bun ${read('.bun-version').trim()}`,
    'Geist and Geist Mono',
    'go-yaml 3.0.5',
    'Rust standard library',
];

// invariant: pnpm puts its own tools in the first YAML document. The workspace graph is in the last one.
const documents: unknown = Bun.YAML.parse(read('pnpm-lock.yaml'));
const lock: unknown = Array.isArray(documents) ? documents.at(-1) : documents;
const under = (from: unknown, ...keys: readonly string[]): unknown => {
    const [key, ...left] = keys;
    return key === undefined ? from : under(fieldOf(from, key), ...left);
};
const needs = (held: unknown, kind: string) =>
    Object.entries(fieldOf(held, kind) ?? {}).map(([name, one]) => {
        const version = typeof one === 'string' ? one : under(one, 'version');
        return `${name}@${String(version)}`;
    });
function closure(from: readonly string[]): readonly string[] {
    const held = new Set<string>();
    const left = from.filter((key) => !key.includes('@link:'));
    for (let key = left.pop(); key !== undefined; key = left.pop()) {
        if (!held.has(key)) {
            held.add(key);
            left.push(...needs(under(lock, 'snapshots', key), 'dependencies'));
        }
    }
    return [...held];
}
const bare = (key: string) => key.replace(/\(.*$/u, '').replace(/@(?=\d)/u, ' ');
const direct = shipped.flatMap((folder) => needs(under(lock, 'importers', folder), 'dependencies'));
const taken = closure(direct);
const optional = closure(
    taken.flatMap((key) => needs(under(lock, 'snapshots', key), 'optionalDependencies')),
);

// value: the crates of each lockfile, and those of them the page leaves out, as `make licenses` wrote them.
const folders = ['apps/desktop/native', 'packages/native/door'];
const unshipped: unknown = JSON.parse(read('specs/shipped/licenses/__fixtures__/unshipped.json'));
const left = (folder: string): readonly unknown[] => {
    const held = fieldOf(unshipped, folder);
    return Array.isArray(held) ? held : [];
};

// value: a source is linked by the page and the app, and those of the LGPL parts by the page's own words too.
const told = (at: string) =>
    page.includes(at) && credits.includes(at) && (ours.includes(at) || !/WebKit|tinycc/u.test(at));

describe('licenses', () => {
    test('each package the lockfile gives a program of the release is on the page', () => {
        // Given - the packages those programs declare, and all that these need in turn

        // Then - each is on the page at its version, and those of a choice Spwn leaves out by their name
        expect(taken.map(bare)).toContain('tweetnacl 0.14.5');
        expect(taken.map(bare).filter((part) => !named.includes(part))).toStrictEqual([]);
        const names = optional.map((key) => bare(key).replace(/ .*$/u, ''));
        expect(names.filter((name) => !page.includes(`\`${name}\``))).toStrictEqual([]);
    });

    test('each crate of the lockfiles is on the page, or among those no release takes', () => {
        // Given - every crate of both lockfiles, those another one brings included

        // Then - each is in one place, and neither place holds one the lockfiles have not
        expect(locked('apps/desktop/native').length).toBeGreaterThan(300);
        const lost = folders.flatMap((folder) =>
            locked(folder).filter((name) => !named.includes(name) && !left(folder).includes(name)),
        );
        expect(lost).toStrictEqual([]);
        const gone = folders.flatMap((folder) =>
            left(folder).filter((name) => !locked(folder).includes(String(name))),
        );
        expect(gone).toStrictEqual([]);
        const known = new Set([...folders.flatMap(locked), ...taken.map(bare)]);
        expect(named.length).toBeGreaterThan(200);
        expect(named.filter((part) => !known.has(part))).toStrictEqual([]);
    });

    test('the app carries the license of each part the page names, and of no other', () => {
        // Given - the parts listed in the file macOS shows in the About window

        // Then - they are the page's, each with its text below the list, in a file the bundle takes
        expect([...new Set(carried)].toSorted()).toStrictEqual(
            [
                ...new Set([...loose, ...named, ...inside().parts.map(({ name }) => within(name))]),
            ].toSorted(),
        );
        expect(carried.filter((part) => credits.split(part).length < 3)).toStrictEqual([]);
        const said = loose.flatMap((part) => part.split(/ (?=\d)/u));
        expect(said.filter((word) => !page.includes(word))).toStrictEqual([]);
        expect(read('apps/desktop/native/tauri.conf.json')).toContain(
            '"Credits.rtf": "Credits.rtf"',
        );
    });

    test('the parts inside Bun are those of the version pinned, each on the page', () => {
        // Given - the parts read from the sources of Bun

        // Then - they are of the version Spwn ships, and the page names each, WebKit and tinycc with their source
        const { bun, parts } = inside();
        expect(bun).toBe(read('.bun-version').trim());
        expect(parts.length).toBeGreaterThan(200);
        expect(parts.filter(({ name }) => !ofBun.includes(`\`${name}\``))).toStrictEqual([]);
        const free = parts.filter(({ license }) => /LGPL-2.*|MPL-2/u.test(license));
        const sources = free.flatMap(({ source }) => (source === undefined ? [] : [source]));
        expect(sources.length).toBeGreaterThan(5);
        expect(sources.filter((at) => !told(at))).toStrictEqual([]);
    });
});
