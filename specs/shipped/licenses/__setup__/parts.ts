import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const tree = fileURLToPath(new URL('../../../..', import.meta.url));

// value: a part of another person that a release holds: its name with its version, its license, and the texts it asks
// to be kept with.
export type Part = {
    readonly license: string;
    readonly name: string;
    readonly texts: readonly string[];
};

// value: a file of the repository, by its path from the root.
export const read = (file: string): string => readFileSync(join(tree, file), 'utf8');

// value: what a value of JSON holds under a key, none where it holds none.
export function fieldOf(from: unknown, key: string): unknown {
    return typeof from === 'object' && from !== null
        ? new Map<string, unknown>(Object.entries(from)).get(key)
        : undefined;
}

const word = (from: unknown, key: string) => {
    const held = fieldOf(from, key);
    return typeof held === 'string' ? held : '';
};
const list = (from: unknown, key: string): readonly unknown[] => {
    const held = fieldOf(from, key);
    return Array.isArray(held) ? held : [];
};

// value: the texts a package keeps its terms in, by the names people give them.
function textsIn(folder: string): readonly string[] {
    return readdirSync(folder)
        .filter((name) => /^(?:copying|copyright|licen[cs]e|notice|unlicense)/iu.test(name))
        .filter((name) => !/\.(?:html|json|spdx)$/iu.test(name))
        .toSorted()
        .flatMap((name) => {
            try {
                return [readFileSync(join(folder, name), 'utf8')];
            } catch {
                return [];
            }
        });
}

// value: the folder of a package as a program of that folder finds it.
function found(from: string, name: string): string {
    const here = join(from, 'node_modules', name);
    if (existsSync(join(here, 'package.json'))) {
        return realpathSync(here);
    }
    if (from === dirname(from)) {
        throw new Error(`no package ${name} is installed: make install`);
    }
    return found(dirname(from), name);
}

// value: a license in one form, its choices sorted, `MIT/Apache-2.0` as `Apache-2.0 OR MIT`.
function choices(license: string): string {
    return / AND /u.test(license)
        ? license
        : license
              .split(/\/| OR /u)
              .toSorted()
              .join(' OR ');
}

// value: the packages of other people that the programs hold, and those they need in turn.
export function packages(): readonly Part[] {
    const parts = new Map<string, Part>();
    const left = ['app/cli', 'app/desktop', 'app/engine', 'core', 'ui/components/package'].map(
        (folder) => realpathSync(join(tree, folder)),
    );
    for (let folder = left.pop(); folder !== undefined; folder = left.pop()) {
        const own: unknown = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
        const name = `${word(own, 'name')} ${word(own, 'version')}`;
        if (!parts.has(name)) {
            if (folder.includes('/node_modules/')) {
                const [older] = list(own, 'licenses');
                const license = word(own, 'license') || word(older, 'type');
                parts.set(name, { license: choices(license), name, texts: textsIn(folder) });
            }
            for (const need of Object.keys(fieldOf(own, 'dependencies') ?? {})) {
                if (!need.startsWith('@spwn/')) {
                    left.push(found(folder, need));
                }
            }
        }
    }
    return [...parts.values()].toSorted((one, other) => one.name.localeCompare(other.name, 'en'));
}

// value: the crate whose text stands for one that keeps none, both of one author or of one project.
const kin: Readonly<Record<string, string>> = {
    'alloc-stdlib': 'alloc-no-stdlib',
    selectors: 'cssparser',
};

// value: the MIT license as its crate's authors give it, for a crate that names it and keeps no text.
function mit(authors: readonly unknown[], name: string): string {
    const held = authors.map((one) => String(one).replace(/ <.*$/u, '')).join(', ');
    const words = read('LICENSE').split('\n\n').slice(2).join('\n\n');
    return `MIT License\n\nCopyright (c) ${held === '' ? `the authors of ${name}` : held}\n\n${words}`;
}

// value: the crates a build for an Apple silicon Mac takes, a crate of native code alone, read of its lockfile.
export function crates(folder: string): readonly Part[] {
    const asked = Bun.spawnSync(
        [
            'cargo',
            'metadata',
            '--format-version=1',
            '--locked',
            '--filter-platform=aarch64-apple-darwin',
        ],
        { cwd: join(tree, folder) },
    );
    if (asked.exitCode !== 0) {
        throw new Error(asked.stderr.toString());
    }
    const said: unknown = JSON.parse(asked.stdout.toString());
    const known = new Map(list(said, 'packages').map((one) => [word(one, 'id'), one]));
    const nodes = new Map(
        list(fieldOf(said, 'resolve'), 'nodes').map((one) => [word(one, 'id'), one]),
    );
    const root = word(fieldOf(said, 'resolve'), 'root');
    const held = new Set<string>();
    const left = [root];
    for (let id = left.pop(); id !== undefined; id = left.pop()) {
        if (!held.has(id)) {
            held.add(id);
            left.push(
                ...list(nodes.get(id), 'deps')
                    .filter((one) =>
                        list(one, 'dep_kinds').some((kind) => fieldOf(kind, 'kind') === null),
                    )
                    .map((one) => word(one, 'pkg')),
            );
        }
    }
    held.delete(root);
    const folderOf = (one: unknown) => dirname(word(one, 'manifest_path'));
    return [...held]
        .map((id) => known.get(id))
        .map((one) => {
            const name = word(one, 'name');
            const license = choices(word(one, 'license'));
            const like = [...known.values()].find((other) => word(other, 'name') === kin[name]);
            const kept = [one, like].filter(Boolean).map(folderOf).map(textsIn);
            const texts = kept.find((some) => some.length > 0) ?? [];
            const own =
                texts.length === 0 && license.includes('MIT')
                    ? [mit(list(one, 'authors'), name)]
                    : texts;
            return { license, name: `${name} ${word(one, 'version')}`, texts: own };
        })
        .toSorted((one, other) => one.name.localeCompare(other.name, 'en'));
}

// value: the parts no lockfile holds, each with the text its owner gives.
export function others(): readonly Part[] {
    return [
        {
            license: 'MIT, with parts under LGPL-2, LGPL-2.1 and others',
            name: `Bun ${read('.bun-version').trim()}`,
            texts: ['bun-license', 'lgpl-2', 'lgpl-2.1'].map((name) =>
                read(`docs/_assets/${name}.txt`),
            ),
        },
        {
            license: 'OFL-1.1',
            name: 'Geist and Geist Mono',
            texts: [read('ui/components/package/src/graphite/fonts/LICENSE')],
        },
        {
            license: 'MIT and Apache-2.0',
            name: 'go-yaml 3.0.5',
            texts: [read('docs/_assets/go-yaml-license.txt')],
        },
        {
            license: 'Apache-2.0 OR MIT',
            name: 'Rust standard library',
            texts: [mit(['The Rust Project Contributors'], 'Rust')],
        },
    ];
}
