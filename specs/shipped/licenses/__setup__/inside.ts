import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { crates, packages, read, tree, word } from './parts.ts';
import type { Part } from './parts.ts';
import { ports } from './ports.ts';
import { comments, heads, raw, run, taken, work } from './sources.ts';

const bun = read('.bun-version').trim();

// value: the libraries Bun builds from their own source, by the name of its file for each: the license, and the files
// that hold its terms. The others it names there are crates, or for Windows alone.
const linked: Readonly<Record<string, readonly [license: string, ...files: string[]]>> = {
    boringssl: ['Apache-2.0 and others', 'LICENSE', 'third_party/fiat/LICENSE'],
    brotli: ['MIT', 'LICENSE'],
    cares: ['MIT', 'LICENSE.md'],
    hdrhistogram: ['BSD-2-Clause OR CC0-1.0', 'LICENSE.txt', 'COPYING.txt'],
    highway: ['Apache-2.0 OR BSD-3-Clause', 'LICENSE'],
    libarchive: ['BSD-2-Clause and others', 'COPYING'],
    libdeflate: ['MIT', 'COPYING'],
    'libjpeg-turbo': ['BSD-3-Clause, IJG and Zlib', 'LICENSE.md', 'README.ijg'],
    libspng: ['BSD-2-Clause', 'LICENSE'],
    libwebp: ['BSD-3-Clause', 'COPYING', 'PATENTS'],
    lshpack: ['MIT', 'LICENSE'],
    lsqpack: ['MIT', 'LICENSE'],
    lsquic: ['MIT and BSD-3-Clause', 'LICENSE', 'LICENSE.chrome'],
    mimalloc: ['MIT', 'LICENSE'],
    picohttpparser: ['Artistic-1.0-Perl OR MIT', 'picohttpparser.h'],
    tinycc: ['LGPL-2.1', 'COPYING', 'RELICENSING'],
    zlib: ['Zlib', 'LICENSE.md'],
    zstd: ['BSD-3-Clause OR GPL-2.0', 'LICENSE'],
};
const elsewhere = new Set(['libuv', 'lolhtml', 'rust-argon2']);

type Pin = { readonly name: string; readonly repository: string; readonly version: string };

// value: the repository and the commit a file of the build of Bun names.
const pinnedIn = (said: string) => ({
    repository: /repo: "(?<at>[^"]+)"/u.exec(said)?.groups?.at,
    version: /_COMMIT = "(?<at>\w+)"/u.exec(said)?.groups?.at,
});

// value: the version of each library, as the build of Bun pins it.
function pins(folder: string): readonly Pin[] {
    const at = join(folder, 'scripts/build/deps');
    return readdirSync(at).flatMap((file) => {
        const said = readFileSync(join(at, file), 'utf8');
        const { repository, version } = pinnedIn(said);
        const name = file.replace('.ts', '');
        return repository === undefined || version === undefined || elsewhere.has(name)
            ? []
            : [{ name, repository, version }];
    });
}

function library({ name, repository, version }: Pin): Part {
    const [license, ...files] = linked[name] ?? [];
    if (license === undefined) {
        throw new Error(`Bun links ${name}, whose license is unread: name its files in inside.ts`);
    }
    const folder = taken(
        repository,
        version,
        files.map((file) => `/${file}`),
    );
    const texts = files.map((file) => readFileSync(join(folder, file), 'utf8'));
    return {
        license,
        name: `${repository.split('/')[1] ?? name} ${version.slice(0, 10)}`,
        source: `https://github.com/${repository}/tree/${version}`,
        texts: texts.map((text, at) =>
            files[at]?.endsWith('.h') === true ? (text.match(comments)?.[0] ?? text) : text,
        ),
    };
}

const engine = ['JavaScriptCore', 'WTF', 'bmalloc'].map((name) => `Source/${name}`);

function webkit({ repository, version }: Pin): Part {
    const folder = taken(
        repository,
        version,
        [...engine, 'Source/WebCore/LICENSE-*'].map((one) => `/${one}`),
    );
    const texts = ['Source/WebCore', ...engine]
        .flatMap((under) =>
            readdirSync(join(folder, under), { encoding: 'utf8', recursive: true })
                .filter((name) => /(?:^|\/)(?:COPYING|LICENSE)[^/]*$/u.test(name))
                .toSorted()
                .map((name) => join(folder, under, name)),
        )
        .map((file) => readFileSync(file, 'utf8'));
    return {
        license: 'LGPL-2, LGPL-2.1, BSD-2-Clause and others',
        name: `WebKit ${version.slice(0, 10)}`,
        source: `https://github.com/${repository}/tree/${version}`,
        texts: [...texts, ...heads(folder, engine)],
    };
}

const folder = taken('oven-sh/bun', `refs/tags/bun-v${bun}`, []);
const pinned = pins(folder);
const engineAt = /WEBKIT_VERSION = "(?<at>\w+)"/u.exec(
    readFileSync(join(folder, 'scripts/build/deps/webkit.ts'), 'utf8'),
)?.groups?.at;
if (engineAt === undefined) {
    throw new Error(`Bun ${bun} pins no WebKit`);
}
const engineOf: Pin = { name: 'webkit', repository: 'oven-sh/WebKit', version: engineAt };

// value: the crates Bun takes from a folder beside its own source, fetched before cargo reads them.
for (const name of ['lolhtml', 'rust-argon2']) {
    const said = readFileSync(join(folder, `scripts/build/deps/${name}.ts`), 'utf8');
    const { repository = '', version = '' } = pinnedIn(said);
    run(folder, 'mkdir', '-p', 'vendor');
    run(folder, 'mv', taken(repository, version, []), `vendor/${name}`);
}
const fallbacks = join(folder, 'src/node-fallbacks');
run(fallbacks, 'bun', 'install', '--frozen-lockfile', '--ignore-scripts');

const icu = word(
    JSON.parse(await raw(engineOf.repository, engineOf.version, 'icu/source.json')),
    'version',
);
const node = /NODEJS_VERSION[^"]*"(?<at>[\d.]+)"/u.exec(
    readFileSync(join(folder, 'scripts/build/deps/nodejs-headers.ts'), 'utf8') +
        readFileSync(join(folder, 'scripts/build/config.ts'), 'utf8'),
)?.groups?.at;
if (node === undefined) {
    throw new Error(`Bun ${bun} names no version of Node.js`);
}
const terms = await raw('nodejs/node', `v${node}`, 'LICENSE');
const [nodes = ''] = terms.split('The externally maintained libraries');
const known = [
    ...packages([fallbacks]),
    ...['aarch64-apple-darwin', 'aarch64-unknown-linux-gnu'].flatMap((one) => crates(folder, one)),
];
const libraries = pinned.map(library);
const certificates = readFileSync(join(folder, 'packages/bun-usockets/certdata.txt'), 'utf8');
const own: readonly Part[] = [
    webkit(engineOf),
    {
        license: 'Unicode-3.0 and others',
        name: `ICU ${icu}`,
        texts: [await raw('unicode-org/icu', `release-${icu}`, 'LICENSE')],
    },
    { license: 'MIT', name: `Node.js ${node}`, texts: [nodes] },
    {
        license: 'Apache-2.0',
        name: 'uSockets',
        texts: [readFileSync(join(folder, 'packages/bun-usockets/LICENSE'), 'utf8')],
    },
    {
        license: 'Apache-2.0',
        name: 'uWebsockets',
        texts: [readFileSync(join(folder, 'packages/bun-uws/LICENSE'), 'utf8')],
    },
    {
        license: 'Apache-2.0',
        name: 'typescript-go',
        texts: ['LICENSE', 'NOTICE.txt'].map((name) =>
            readFileSync(join(folder, 'test/cli/check/typescript-go', name), 'utf8'),
        ),
    },
    {
        license: 'Unlicense',
        name: 'clap',
        texts: [readFileSync(join(folder, 'src/clap/LICENSE'), 'utf8')],
    },
    {
        license: 'MPL-2.0',
        name: 'Mozilla root certificates',
        source: `https://github.com/oven-sh/bun/blob/bun-v${bun}/packages/bun-usockets/certdata.txt`,
        texts: [
            certificates.slice(0, certificates.indexOf('\n\n')).replaceAll(/^# ?/gmu, '').trim(),
        ],
    },
    {
        license: 'BSD-2-Clause, MIT, LGPL-2.1 and others',
        name: 'files Bun copied',
        texts: heads(folder, ['src', 'packages/bun-usockets', 'packages/bun-uws']),
    },
];
const base = [...own, ...libraries, ...known];
// value: what Bun's page calls some of them, so that none is read twice.
const called = ['boringssl', 'ls-hpack', 'ls-qpack', 'lol-html', 'picohttp', 'libicu', 'libuv'];
const held = [
    ...called,
    ...base.map(({ name }) => name.replace(/ [^ ]+$/u, '')),
    'uSockets',
    'uWebsockets',
    'zlib-ng',
    'c-ares',
];
const parts = [
    ...new Map([...base, ...(await ports(folder, held))].map((one) => [one.name, one])).values(),
];
const empty = parts.filter(({ texts }) => texts.every((text) => text.trim() === ''));
if (empty.length > 0) {
    throw new Error(`no text of the license of ${empty.map(({ name }) => name).join(', ')}`);
}

const texts = [...new Set(parts.flatMap((one) => one.texts))];
const numbered = parts.map((one) => ({
    ...one,
    texts: one.texts.map((text) => texts.indexOf(text)),
}));
writeFileSync(
    join(tree, 'specs/shipped/licenses/__fixtures__/inside-bun.json'),
    `${JSON.stringify({ bun, parts: numbered, texts }, undefined, 4)}\n`,
);
rmSync(work, { recursive: true });
