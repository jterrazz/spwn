import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mit, word } from './parts.ts';
import type { Part } from './parts.ts';
import { fetched } from './sources.ts';

// value: the names a repository gives the file of its terms.
const names = [
    'LICENSE',
    'LICENSE.md',
    'LICENSE.txt',
    'LICENSE.TXT',
    'LICENCE',
    'license',
    'COPYING',
    'LICENSE-MIT',
    'LICENSE-MIT.txt',
    'MIT-LICENSE.txt',
    'license.md',
    'license.txt',
    'README.md',
];

async function first(root: string): Promise<string> {
    for (const name of names) {
        const text = await fetched(`${root}/${name}`);
        if (text !== undefined && /licen[cs]e|permission|copyright/iu.test(text)) {
            return text;
        }
    }
    return '';
}

// value: where the terms of a project Bun links to stand: its repository, or its package.
async function rootOf(address: string): Promise<string> {
    const { repository, version = 'HEAD' } =
        /github\.com\/(?<repository>[^/]+\/[^/#]+)(?:\/(?:blob|tree)\/(?<version>[^/]+))?/u.exec(
            address,
        )?.groups ?? {};
    if (repository !== undefined) {
        const at = ['main', 'master', 'canary'].includes(version) ? 'HEAD' : version;
        return `https://raw.githubusercontent.com/${repository}/${at}`;
    }
    const crate = /crates\.io\/crates\/(?<name>.+)/u.exec(address)?.groups?.name;
    if (crate !== undefined) {
        const said: unknown = JSON.parse(
            (await fetched(`https://crates.io/api/v1/crates/${crate}`)) ?? '{}',
        );
        const about = new Map(Object.entries(said ?? {}));
        return await rootOf(word(about.get('crate'), 'repository'));
    }
    return address.replace(/^https:\/\/npmjs\.com\/package/u, 'https://cdn.jsdelivr.net/npm');
}

// value: the ISC license, for a project that names it and keeps no text.
const isc = [
    'Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby',
    'granted, provided that the above copyright notice and this permission notice appear in all copies.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING',
    'ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL,',
    'DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,',
    'WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE',
    'USE OR PERFORMANCE OF THIS SOFTWARE.',
].join('\n');

// value: the terms a project gives, or those of the license it names where it gives none.
function given(text: string, license: string, name: string): string {
    if (/hereby|redistribution|apache/iu.test(text)) {
        return text;
    }
    return license === 'ISC'
        ? `ISC License\n\nCopyright (c) the authors of ${name}\n\n${isc}`
        : mit([], name);
}

// value: the address of a project whose link leads elsewhere than its terms: acorn keeps them in a folder, and the
// MIT license Bun names for the last one is that of its versions before 3, the later ones being under MPL-2.0.
const moved: Readonly<Record<string, string>> = {
    acorn: 'https://raw.githubusercontent.com/acornjs/acorn/HEAD/acorn',
    'acorn-walk': 'https://raw.githubusercontent.com/acornjs/acorn/HEAD/acorn-walk',
    'postcss-values-parser': 'https://cdn.jsdelivr.net/npm/postcss-values-parser@2.0.3',
};

// value: the licenses Bun's page writes out in words, by the names of the lists.
const listed: Readonly<Record<string, string>> = {
    'BSD-3-Clause / IJG / zlib': 'BSD-3-Clause, IJG and Zlib',
    'dual-licensed under the BSD License or GPLv2 license': 'BSD-3-Clause OR GPL-2.0',
    'dual-licensed under the Perl License or the MIT License': 'Artistic-1.0-Perl OR MIT',
    'several licenses': 'BSD-2-Clause and others',
    zlib: 'Zlib',
};

// value: a license by the name the lists of licenses give it.
function spelled(license: string): string {
    const name = license
        .trim()
        .replace(/ licensed$/u, '')
        .replace('Apache 2.0', 'Apache-2.0')
        .replace(/BSD (?=\d)/u, 'BSD-');
    return listed[name] ?? name;
}

// invariant: Apache-2.0 asks that the notice a project keeps beside it goes with its work.
async function noticed(root: string, license: string): Promise<readonly string[]> {
    if (!license.startsWith('Apache')) {
        return [];
    }
    const found = await Promise.all(
        ['NOTICE', 'NOTICE.txt'].map(async (name) => await fetched(`${root}/${name}`)),
    );
    return found.flatMap((text) => text ?? []);
}

// value: the files of terms a project keeps beside its license, which go with its work too.
const beside: Readonly<Record<string, string>> = {
    'libjpeg-turbo': 'README.ijg',
    libwebp: 'PATENTS',
};

// value: the projects Bun says it holds parts of, those it pins no version of: each with the terms its owner gives.
export async function ports(folder: string, held: readonly string[]): Promise<readonly Part[]> {
    const page = readFileSync(join(folder, 'LICENSE.md'), 'utf8');
    const rows = page.split('\n').filter((line) => line.startsWith('| '));
    const found = rows.flatMap((row) => {
        const license =
            row
                .split('|')
                .at(-2)
                ?.replaceAll(/\[(?<name>[^\]]+)\]\([^)]*\)/gu, '$<name>') ?? '';
        const links = [
            ...row
                .split('|')
                .slice(1, -2)
                .join('|')
                .matchAll(/\[(?<name>[^\]]+)\]\((?<address>https:\/\/[^)]+)\)/gu),
        ];
        return links.map(([, name = '', address = '']) => ({ address, license, name }));
    });
    const wanted = found
        .map((one) => ({
            ...one,
            license: spelled(one.license),
            name: one.name.replaceAll('`', ''),
        }))
        .filter(
            ({ address, name }) =>
                /github\.com|npmjs|crates\.io/u.test(address) && !held.includes(name),
        );
    const parts = [...new Map(wanted.map((one) => [one.name, one])).values()];
    return await Promise.all(
        parts.map(async ({ address, license, name }) => {
            const root = moved[name] ?? (await rootOf(address));
            const text = await first(root);
            const also = beside[name];
            const more = [
                ...(await noticed(root, license)),
                ...(also === undefined ? [] : [(await fetched(`${root}/${also}`)) ?? '']),
            ];
            return { license, name, texts: [given(text, license, name), ...more] };
        }),
    );
}
