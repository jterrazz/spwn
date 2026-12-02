import { keysOf, manifestOf, parsed } from '../fields.ts';
import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    coreFile,
    isScript,
    marker,
    proof,
    proves,
    walk,
    within,
    withinEmulator,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { patchedRefusals } from './patched.ts';
import { withinSandbox } from './sandbox.ts';

// value: the libraries the workspace may depend on, and the places that import each; the folder of these laws may
// import each of them too. The window and its components are drawn with React, and the window reaches its shell
// through Tauri's API. The link rides ssh2 in the one folder of its transport (ADR-028, plan amendment 57).
const libraries: Readonly<Record<string, readonly string[]>> = {
    '@tauri-apps/api': ['app/desktop'],
    react: ['app/desktop', 'ui'],
    'react-dom': ['app/desktop'],
    ssh2: ['core/engine/link/internal/infrastructure/door'],
};

const replaces = 'the workspace requires the listed libraries alone, and replaces none';

// value: the one member that declares a listed library's types, never published, and what it may hold beside its
// declarations: its manifest and the configuration of the workspace's tools at its root (plan amendment 77).
const declares = '@types/ssh2';

const configuration = /^(?:package\.json|tsconfig\.json|[^/]+\.config\.[cm]?ts)$/u;

const declaration = /\.d\.[cm]?ts$/u;

const alone = `${declares} holds declarations alone: no code, unpublished, and nothing a consumer installs beside it`;

const installed = ['dependencies', 'optionalDependencies', 'peerDependencies'] as const;

function declaring(tree: Tree): readonly string[] {
    const member = tree.members.find((each) => each.name === declares);
    if (member === undefined) {
        return [];
    }
    const manifest = manifestOf(tree.files.read(`${member.folder}/package.json`)) ?? {};
    const code = walk(tree, member.folder, (path) => {
        const inside = path.slice(member.folder.length + 1);
        return !configuration.test(inside) && !declaration.test(inside);
    }).map((file) => `${file}: is no declaration: ${alone}`);
    const published =
        manifest.private === true
            ? []
            : [`${member.folder}/package.json: is not private: ${alone}`];
    const needs = installed.flatMap((field) =>
        keysOf(manifest[field]).map(
            (name) => `${member.folder}/package.json: ${field} names ${name}: ${alone}`,
        ),
    );
    return [...code, ...published, ...needs];
}

// value: an import of the native door's file is the doors' rule to judge, never a place outside the skeleton.
function native(path: string): boolean {
    return path.endsWith('.door') || path.endsWith('.node');
}

function placed(tree: Tree, file: string, name: string): boolean {
    const places = libraries[name];
    return (
        places !== undefined &&
        ((tree.laws !== '' && within(file, tree.laws)) ||
            places.some((place) => within(file, place)))
    );
}

// value: the root's proofs, the emulator and tier R's harness, which a proof imports from outside the skeleton.
function forProofs(path: string): boolean {
    return within(path, marker) || withinEmulator(path) || withinSandbox(path);
}

function judgedEdge(tree: Tree, file: string, edge: Edge): string | undefined {
    const { target } = edge;
    if (target.kind === 'local') {
        const outside =
            zoneOf(tree, target.path) === '' && target.path !== coreFile && !native(target.path);
        const proofs = proof(tree, file) && forProofs(target.path);
        return outside && !proofs
            ? `${file}: imports ${target.path}, which is not the skeleton`
            : undefined;
    }
    if (
        target.kind === 'library' &&
        !placed(tree, file, target.name) &&
        !proves(tree, file, edge.specifier)
    ) {
        return `${file}: imports ${target.name}, a library the skeleton does not list for it`;
    }
    return undefined;
}

function imported(tree: Tree): readonly string[] {
    const laws = tree.laws === '' ? [] : walk(tree, tree.laws, isScript);
    return [...zoneScripts(tree), ...laws].flatMap((file) => {
        const facts = factsOf(tree, file);
        const unread = facts.unread.map(
            (said) =>
                `${file}: imports by ${said}: an import names its module in a literal, so that the graph reads it`,
        );
        const edges = facts.edges
            .map((edge) => judgedEdge(tree, file, edge))
            .filter((said): said is string => said !== undefined);
        return [...unread, ...edges];
    });
}

function required(tree: Tree): readonly string[] {
    const workspace = new Set(tree.members.map((member) => member.name));
    const depended = tree.members.flatMap((member) =>
        member.dependencies
            .filter((name) => !workspace.has(name) && libraries[name] === undefined)
            .map((name) => `${member.folder}/package.json: depends on ${name}: ${replaces}`),
    );
    const declared = parsed(tree.files.read('pnpm-workspace.yaml')) ?? {};
    const root = manifestOf(tree.files.read('package.json')) ?? {};
    const pinned: unknown =
        typeof root.pnpm === 'object' && root.pnpm !== null
            ? Reflect.get(root.pnpm, 'overrides')
            : undefined;
    const replaced = [
        ['pnpm-workspace.yaml', keysOf(declared.overrides)],
        [
            'package.json',
            [...keysOf(root.overrides), ...keysOf(root.resolutions), ...keysOf(pinned)],
        ],
    ] as const;
    const overridden = replaced
        .filter(([, names]) => names.length > 0)
        .map(([file, names]) => `${file}: overrides ${names.join(', ')}: ${replaces}`);
    return [...depended, ...overridden, ...patchedRefusals(tree.files, declared, replaces)];
}

export const apart: Rule = {
    check: (tree) => [...imported(tree), ...required(tree), ...declaring(tree)],
    id: 'I-10',
    name: 'the skeleton imports nothing it replaces',
    protects:
        'the new tree builds and is read with the old one deleted, and every import is one the graph can read',
};
