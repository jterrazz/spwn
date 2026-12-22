import { applies, resolve } from '@spwn/core/extension';
import type { Extension, Traits } from '@spwn/core/extension';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';

export const extensions = resolvePath(import.meta.dir, '../../../../extensions');

// value: the file the matrix is written to, beside its test: no file stands at the root of the extensions.
export const matrixFile = resolvePath(import.meta.dir, '../adapters.txt');

// value: the fixture machines every extension of the build is read against (plan amendment 159,
// `design/EXTENSION-ADAPTERS.md` section 7.3): This Mac, a macOS guest, Ubuntu, Debian, and a Linux guest that says no
// distribution. Debian is here from the first day: it proves a distribution needs no edit of the engine.
export const machines: readonly (readonly [string, Traits])[] = [
    [
        'this-mac',
        {
            arch: 'arm64',
            distro: 'macos',
            like: [],
            role: 'host',
            system: 'macos',
            version: '26.1',
        },
    ],
    [
        'macos-guest',
        {
            arch: 'arm64',
            distro: 'macos',
            like: [],
            role: 'guest',
            system: 'macos',
            version: '26.1',
        },
    ],
    [
        'ubuntu-guest',
        {
            arch: 'aarch64',
            distro: 'ubuntu',
            like: ['debian'],
            role: 'guest',
            system: 'linux',
            version: '24.04',
        },
    ],
    [
        'debian-guest',
        {
            arch: 'aarch64',
            distro: 'debian',
            like: [],
            role: 'guest',
            system: 'linux',
            version: '12',
        },
    ],
    [
        'unknown-linux-guest',
        { arch: 'aarch64', distro: '', like: [], role: 'guest', system: 'linux', version: '' },
    ],
];

function isValue(exported: unknown): exported is () => Extension {
    return typeof exported === 'function';
}

// invariant: every extension of the tree written in TypeScript, by its folder, its value the function its
// `extension.ts` exports under its own name: this matrix names no extension and leaves none out.
export async function built(): Promise<readonly Extension[]> {
    const names = readdirSync(extensions, { withFileTypes: true })
        .filter(
            (entry) =>
                entry.isDirectory() && existsSync(join(extensions, entry.name, 'extension.ts')),
        )
        .map((entry) => entry.name)
        .toSorted();
    const values: Extension[] = [];
    for (const name of names) {
        const loaded: unknown = await import(join(extensions, name, 'extension.ts'));
        const exported: unknown =
            typeof loaded === 'object' && loaded !== null ? Reflect.get(loaded, name) : undefined;
        if (!isValue(exported)) {
            throw new TypeError(`extensions/${name}/extension.ts exports no \`${name}\``);
        }
        values.push(exported());
    }
    return values;
}

function selector(on: { readonly role?: string; readonly system: string }): string {
    return on.role === undefined ? on.system : `${on.system}.${on.role}`;
}

function row(cells: readonly string[]): string {
    return `${cells.map((cell, at) => (at === cells.length - 1 ? cell : cell.padEnd(at === 0 ? 24 : 20))).join('')}\n`;
}

// value: the matrix: for each extension, whether it applies to each fixture machine, then each part it adapts, the
// selector that resolves there or `-`, an optional part marked `?`. A typo in a selector, an extension that stops
// applying somewhere, Debian losing a page: each is a diff of this one file.
export function matrix(all: readonly Extension[]): string {
    const lines = [
        '# Written by `make generate` from every extension of the build (plan amendment 159); compared by a test.\n',
        row(['extension', ...machines.map(([name]) => name)]),
    ];
    for (const extension of all) {
        lines.push(
            row([
                extension.name,
                ...machines.map(([, facts]) => (applies(extension, facts) ? 'applies' : '-')),
            ]),
        );
        for (const part of extension.adapters ?? []) {
            lines.push(
                row([
                    `  ${part.name}${part.optional === true ? '?' : ''}`,
                    ...machines.map(([, facts]) => {
                        const found = resolve(part.by, facts);
                        return found === undefined ? '-' : selector(found.on);
                    }),
                ]),
            );
        }
    }
    return lines.join('');
}
