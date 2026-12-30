import { artefact } from './tree.ts';
import type { Tree } from './tree.ts';

// value: the zone of the vocabulary and the machinery, whose bricks are flat; the API of extensions; the suite every
// extension runs; the zone under the machine zone, and the machine zone; the one file outside it that names its bricks; the one
// folder name that marks test-only code in a unit and at the root; the emulator, the member of its own every proof
// composes its machines from.
export const kernel = 'packages/core/kernel';
export const api = 'packages/core/extension';
export const conformance = 'packages/core/engine/__tests__/extensiontest';
export const engineZone = 'packages/core/engine';
export const machineZone = 'packages/core/machine';
export const coreFile = 'packages/core/core.ts';
export const marker = 'specs';
export const emulatorFolders = [
    'packages/test/case',
    'packages/test/double',
    'packages/test/specs/__setup__',
    'packages/test/specs/emulator',
    'packages/test/specs/oracle',
] as const;

// value: the folders a TypeScript member keeps its tests in, beside the module they test.
const testFolders = new Set(['__expected__', '__fixtures__', '__tests__']);

// value: the layers of a brick, each importing only the ones before it; the last is its proofs, and everything that
// exists for them alone.
const layers = [
    'contract',
    'internal/domain',
    'internal/application',
    'internal/infrastructure',
    '.',
    marker,
];

export const domainLayer = 1;
export const applicationLayer = 2;

// value: the folders of a brick that hold no layered code: what the window draws with, the member of an older runner
// nested in it, and the skill an agent reads.
const unlayered = new Set(['display', 'package', 'skill']);

const script = /\.[cm]?tsx?$/u;

export function isScript(path: string): boolean {
    return script.test(path);
}

export function walk(
    tree: Tree,
    folder: string,
    keep: (path: string) => boolean,
): readonly string[] {
    const found: string[] = [];
    for (const entry of tree.files.list(folder)) {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (artefact(entry.name)) {
            continue;
        }
        if (entry.folder) {
            found.push(...walk(tree, path, keep));
        } else if (keep(path)) {
            found.push(path);
        }
    }
    return found;
}

export function zonePaths(tree: Tree): readonly string[] {
    return [...tree.zones.keys()].toSorted();
}

export function brickPaths(tree: Tree): readonly string[] {
    return [...tree.bricks.keys()].toSorted();
}

// value: the zone a path from the root is in, the folder of the laws standing for its own; empty outside the skeleton.
export function zoneOf(tree: Tree, path: string): string {
    if (tree.laws !== '' && `${path}/`.startsWith(`${tree.laws}/`)) {
        return tree.laws;
    }
    return zonePaths(tree).find((zone) => `${path}/`.startsWith(`${zone}/`)) ?? '';
}

export function brickOf(tree: Tree, path: string): string {
    const parts = path.split('/');
    for (let depth = parts.length; depth > 0; depth -= 1) {
        const folder = parts.slice(0, depth).join('/');
        if (tree.bricks.has(folder)) {
            return folder;
        }
    }
    return '';
}

// value: a file at the root of a member that configures a tool of the workspace, the toolchain's to judge.
function configures(tree: Tree, path: string): boolean {
    const folder = path.slice(0, Math.max(0, path.lastIndexOf('/')));
    return (
        /\.config\.[cm]?ts$/u.test(path) && tree.members.some((member) => member.folder === folder)
    );
}

const scripts = new WeakMap<Tree, readonly string[]>();

// value: every TypeScript file of the zones, zone after zone in the order of their paths, the configuration of the
// workspace's tools aside, walked once per tree.
export function zoneScripts(tree: Tree): readonly string[] {
    const known = scripts.get(tree);
    if (known !== undefined) {
        return known;
    }
    const found = zonePaths(tree).flatMap((zone) =>
        walk(tree, zone, (path) => isScript(path) && !configures(tree, path)),
    );
    scripts.set(tree, found);
    return found;
}

export function underSpecs(path: string): boolean {
    return `/${path}/`.includes(`/${marker}/`);
}

// invariant: a proof is a test file, a file of a folder of tests, or a file under the marked folder of its unit; the
// mark is a place, never a name, so it is read from inside the unit.
export function proof(tree: Tree, path: string): boolean {
    const parts = path.split('/');
    const base = parts.at(-1) ?? '';
    return (
        /\.(?:test|spec)\.[cm]?tsx?$/u.test(base) ||
        parts.some((part) => testFolders.has(part)) ||
        underSpecs(path.slice(brickOf(tree, path).length))
    );
}

// value: the libraries a test is written with, which a proof imports wherever it is.
const testLibraries = [
    'bun:test',
    'vitest',
    '@jterrazz/test',
    '@testing-library',
    '@playwright',
    'playwright',
];

export function proves(tree: Tree, file: string, specifier: string): boolean {
    return (
        proof(tree, file) &&
        testLibraries.some((name) => specifier === name || specifier.startsWith(`${name}/`))
    );
}

// value: the layer a folder of a brick is in, its folders of tests read as the folder they test; -1 for none.
export function layerOf(folder: string): number {
    // invariant: shared helpers live at the root of the brick. A layer's own tests keep that layer.
    if (folder.startsWith('__tests__/')) {
        return layers.indexOf(marker);
    }

    const tested = folder
        .split('/')
        .filter((part) => !testFolders.has(part))
        .join('/');
    const dir = tested === '' ? '.' : tested;
    return layers.findIndex(
        (layer) => dir === layer || (layer !== '.' && dir.startsWith(`${layer}/`)),
    );
}

// value: the layered bricks: the living ones outside the kernel and the program.
export function layered(tree: Tree): readonly string[] {
    return brickPaths(tree).filter((path) => {
        const brick = tree.bricks.get(path);
        return (
            brick?.status === 'living' &&
            brick.zone !== kernel &&
            tree.zones.get(brick.zone)?.program !== true
        );
    });
}

// value: each layered file of a brick, with the folder it sits in from the brick's root.
export function layeredFiles(
    tree: Tree,
    brick: string,
): readonly { readonly file: string; readonly folder: string }[] {
    return walk(tree, brick, isScript)
        .map((file) => {
            const inside = file.slice(brick.length + 1);
            return {
                file,
                folder: inside.includes('/') ? inside.slice(0, inside.lastIndexOf('/')) : '',
            };
        })
        .filter(({ folder }) => !unlayered.has(folder.split('/')[0] ?? ''));
}

export function extensions(tree: Tree): readonly string[] {
    return brickPaths(tree).filter((path) => tree.bricks.get(path)?.extension === true);
}

// value: whether a file is of the specimen extension, the one the zone of extensions names.
export function specimen(tree: Tree, file: string): boolean {
    const brick = tree.bricks.get(brickOf(tree, file));
    return (
        brick?.extension === true &&
        brick.path.slice(brick.path.lastIndexOf('/') + 1) === tree.zones.get(brick.zone)?.specimen
    );
}

export function within(path: string, folder: string): boolean {
    return `${path}/`.startsWith(`${folder}/`);
}

// value: whether a path is the emulator\x27s: its sources, or the proofs the package keeps of them.
export function withinEmulator(path: string): boolean {
    return emulatorFolders.some((folder) => within(path, folder));
}

// value: every file of the emulator\x27s sources and of its proofs the keep function accepts.
export function walkEmulator(tree: Tree, keep: (path: string) => boolean): readonly string[] {
    return emulatorFolders.flatMap((folder) => walk(tree, folder, keep));
}
