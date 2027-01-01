import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const tree = fileURLToPath(new URL('../../../..', import.meta.url));

// value: a part of another person that a release holds: its name with its version, its license, the texts it asks to
// be kept with, and the address of its source where its license asks for that too.
export type Part = {
    readonly license: string;
    readonly name: string;
    readonly source?: string;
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

export const word = (from: unknown, key: string) => {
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
        .filter((name) =>
            /^(?:copying|copyright|licen[cs]e|notice|third-party-notices|unlicense)/iu.test(name),
        )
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
        ? license.replace(/^\((?<all>[^()]*)\)$/u, '$<all>')
        : license
              .split(/ ?\/ ?| OR /u)
              .toSorted()
              .join(' OR ');
}

// value: the terms a package keeps in its manual alone, from the title or the sentence that opens them.
function toldIn(folder: string): readonly string[] {
    const manual = readdirSync(folder).find((name) => /^readme/iu.test(name));
    const said = manual === undefined ? '' : readFileSync(join(folder, manual), 'utf8');
    const [terms = ''] = /^(?:#+ *licen[cs]e|this software is licensed)[\s\S]*/imu.exec(said) ?? [];
    return /copyright/iu.test(terms) ? [terms] : [];
}

// value: the folders of what the programs ship.
export const shipped = [
    'apps/cli',
    'apps/desktop',
    'apps/engine',
    'packages/core',
    'packages/ui/components/package',
];

// value: the packages of other people that the programs of these folders hold, and those they need in turn.
export function packages(folders: readonly string[]): readonly Part[] {
    const parts = new Map<string, Part>();
    const left = folders.map((folder) => realpathSync(resolve(tree, folder)));
    for (let folder = left.pop(); folder !== undefined; folder = left.pop()) {
        const own: unknown = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
        const name = `${word(own, 'name')} ${word(own, 'version')}`;
        if (!parts.has(name)) {
            if (folder.includes('/node_modules/')) {
                const [older] = list(own, 'licenses');
                const license = word(own, 'license') || word(older, 'type');
                const texts = textsIn(folder);
                const told = texts.length > 0 ? texts : toldIn(folder);
                parts.set(name, { license: choices(license), name, texts: told });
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
export function mit(authors: readonly unknown[], name: string): string {
    const held = authors.map((one) => String(one).replace(/ <.*$/u, '')).join(', ');
    const words = read('LICENSE').split('\n\n').slice(2).join('\n\n');
    return `MIT License\n\nCopyright (c) ${held === '' ? `the authors of ${name}` : held}\n\n${words}`;
}

// invariant: MPL-2.0 asks that whoever receives a program is told where the source of its files is, at that version.
const sourceOf = (license: string, name: string, version: string) =>
    license === 'MPL-2.0' ? { source: `https://crates.io/crates/${name}/${version}` } : {};

const byId = (some: readonly unknown[]) => new Map(some.map((one) => [word(one, 'id'), one]));
const shippedBy = (one: unknown) =>
    list(one, 'dep_kinds').some((kind) => fieldOf(kind, 'kind') === null);
const folderOf = (one: unknown) => dirname(word(one, 'manifest_path'));

// value: the crates a build for one platform takes, those of other people alone, read of the lockfile.
export function crates(folder: string, platform = 'aarch64-apple-darwin'): readonly Part[] {
    const asked = Bun.spawnSync(
        ['cargo', 'metadata', '--format-version=1', '--locked', `--filter-platform=${platform}`],
        { cwd: resolve(tree, folder) },
    );
    if (asked.exitCode !== 0) {
        throw new Error(asked.stderr.toString());
    }
    const said: unknown = JSON.parse(asked.stdout.toString());
    const known = byId(list(said, 'packages'));
    const nodes = byId(list(fieldOf(said, 'resolve'), 'nodes'));
    const own = list(said, 'workspace_members').map(String);
    const held = new Set<string>();
    const left = [...own];
    for (let id = left.pop(); id !== undefined; id = left.pop()) {
        if (!held.has(id)) {
            held.add(id);
            const taken = list(nodes.get(id), 'deps').filter(shippedBy);
            left.push(...taken.map((one) => word(one, 'pkg')));
        }
    }
    return [...held]
        .filter((id) => !own.includes(id))
        .map((id) => known.get(id))
        .map((one) => {
            const name = word(one, 'name');
            const license = choices(word(one, 'license'));
            const like = [...known.values()].find((other) => word(other, 'name') === kin[name]);
            const kept = [one, like].filter(Boolean).map(folderOf).map(textsIn);
            const texts = kept.find((some) => some.length > 0) ?? [];
            const given =
                texts.length === 0 && license.includes('MIT')
                    ? [mit(list(one, 'authors'), name)]
                    : texts;
            const version = word(one, 'version');
            return {
                license,
                name: `${name} ${version}`,
                texts: given,
                ...sourceOf(license, name, version),
            };
        })
        .toSorted((one, other) => one.name.localeCompare(other.name, 'en'));
}

// value: every crate of other people a lockfile holds, for every platform.
export function locked(folder: string): readonly string[] {
    const held = /^name = "(?<name>.+)"\nversion = "(?<version>.+)"\nsource = /gmu;
    return [...read(`${folder}/Cargo.lock`).matchAll(held)].map(
        (one) => `${one.groups?.name ?? ''} ${one.groups?.version ?? ''}`,
    );
}

// value: the parts inside Bun, by the names its page gives them, as `make bun-parts` wrote them.
export function inside(): { readonly bun: string; readonly parts: readonly Part[] } {
    const said: unknown = JSON.parse(read('specs/shipped/licenses/__fixtures__/inside-bun.json'));
    const texts = list(said, 'texts').map(String);
    return {
        bun: word(said, 'bun'),
        parts: list(said, 'parts').map((one) => ({
            license: word(one, 'license'),
            name: word(one, 'name'),
            ...(word(one, 'source') === '' ? {} : { source: word(one, 'source') }),
            texts: list(one, 'texts').map((at) => texts[Number(at)] ?? ''),
        })),
    };
}

// value: the name a part inside Bun goes by among the parts of a release.
export const within = (name: string): string => `${name} (in Bun)`;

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
        ...inside().parts.map((part) => ({ ...part, name: within(part.name) })),
        {
            license: 'OFL-1.1',
            name: 'Geist and Geist Mono',
            texts: [read('packages/ui/components/package/src/graphite/fonts/LICENSE')],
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
