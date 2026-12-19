import { builtinModules } from 'node:module';

import { exported, normal } from './members.ts';
import type { Tree } from './tree.ts';

// value: where an import lands: a file of the tree, a module of the runtime, a library, or a subpath a member of the
// workspace does not export.
export type Target =
    | { readonly kind: 'builtin'; readonly name: string }
    | { readonly kind: 'library'; readonly name: string }
    | { readonly kind: 'local'; readonly path: string }
    | { readonly kind: 'unexported'; readonly member: string };

const builtins = new Set(builtinModules);

function packageName(specifier: string): string {
    const parts = specifier.split('/');
    return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? '');
}

// value: the sources a built file's name stands for, as Bun maps them: `.js` to `.ts` and `.tsx`, `.jsx` to `.tsx`,
// `.mjs` to `.mts`, `.cjs` to `.cts`.
const built: Readonly<Record<string, readonly string[]>> = {
    '.cjs': ['.cts'],
    '.js': ['.ts', '.tsx'],
    '.jsx': ['.tsx'],
    '.mjs': ['.mts'],
};

function sourcesOf(joined: string): readonly string[] {
    const extension = /\.[cm]?jsx?$/u.exec(joined)?.[0] ?? '';
    const stem = joined.slice(0, joined.length - extension.length);
    return (built[extension] ?? []).map((source) => `${stem}${source}`);
}

function probed(tree: Tree, joined: string): string {
    const candidates = [
        joined,
        ...sourcesOf(joined),
        `${joined}.ts`,
        `${joined}.tsx`,
        `${joined}.d.ts`,
        `${joined}/index.ts`,
        `${joined}/index.tsx`,
    ];
    return candidates.find((candidate) => tree.files.read(candidate) !== undefined) ?? joined;
}

// invariant: an import is resolved as the bundler resolves it: a relative one by probing its file, a member of the
// workspace through its `exports` alone, and anything else is the runtime's or a library.
export function resolved(tree: Tree, file: string, specifier: string): Target {
    if (
        specifier.startsWith('node:') ||
        specifier.startsWith('bun:') ||
        specifier === 'bun' ||
        builtins.has(specifier)
    ) {
        return { kind: 'builtin', name: specifier };
    }
    if (specifier.startsWith('.') || specifier.startsWith('/')) {
        const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
        return { kind: 'local', path: probed(tree, normal(`${folder}/${specifier}`)) };
    }
    const name = packageName(specifier);
    const member = tree.members.find((candidate) => candidate.name === name);
    if (member === undefined) {
        return { kind: 'library', name };
    }
    const path = exported(member, `.${specifier.slice(name.length)}`);
    return path === undefined ? { kind: 'unexported', member: name } : { kind: 'local', path };
}
