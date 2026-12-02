import type { Entry } from '../../__setup__/files.ts';
import { brickPaths, coreFile, isScript, kernel, marker, walk, zonePaths } from './place.ts';
import type { Rule } from './rule.ts';
import { artefact } from './tree.ts';
import type { Brick, Tree, Zone } from './tree.ts';

// value: the folders a TypeScript member keeps its tests in, which every unit may hold beside what they test.
const tested = ['__expected__', '__fixtures__', '__tests__'];

// value: the names a brick's folder may hold, and nothing else; an extension's, declared by its one value; the
// program's, beside its faces; a brick of the kernel holds its files flat.
const facets = new Set([
    'README.md',
    'brick.yaml',
    'contract',
    'internal',
    'composition.ts',
    marker,
    'skill',
    'page',
    'display',
    'package',
    ...tested,
]);
const extensionFacets = new Set([
    'README.md',
    'extension.yaml',
    'extension.ts',
    'contract',
    'internal',
    marker,
    'skill',
    'page',
    'display',
    'store',
    ...tested,
]);
const programFacets = new Set([
    'README.md',
    'program.yaml',
    'extensions.ts',
    'program.ts',
    marker,
    ...tested,
]);
const kernelFacets = new Set(['README.md', 'brick.yaml', ...tested]);
const internalLayers = new Set(['domain', 'application', 'infrastructure']);
const zoneFiles = new Set(['README.md', 'zone.yaml']);

// value: the three files that make a folder a member of the workspace.
const workspaceFiles = new Set(['package.json', 'studio.config.ts', 'tsconfig.json']);

// invariant: what holds Go and no TypeScript is the oracle's to judge, as the oracle leaves the TypeScript to these
// rules (`specs/port/divergences.md`): a file of Go, and a folder whose files hold Go and no TypeScript at any depth.
function theOracles(tree: Tree, folder: string, entry: Entry): boolean {
    if (!entry.folder) {
        return entry.name.endsWith('.go');
    }
    const files = walk(tree, `${folder}/${entry.name}`, () => true);
    return files.some((file) => file.endsWith('.go')) && !files.some((file) => isScript(file));
}

function entriesOf(tree: Tree, folder: string): readonly Entry[] {
    return tree.files
        .list(folder)
        .filter((entry) => !artefact(entry.name) && !theOracles(tree, folder, entry));
}

function ofTheWorkspace(tree: Tree, folder: string, name: string): boolean {
    return tree.members.some((member) => member.folder === folder) && workspaceFiles.has(name);
}

function declaredByZone(tree: Tree, zone: Zone, entry: Entry): boolean {
    const { name } = entry;
    const ofTheApi =
        zone.api &&
        !entry.folder &&
        (isScript(name) || name === 'api.txt' || name.endsWith('.schema.json'));
    return (
        tree.bricks.has(`${zone.path}/${name}`) ||
        ofTheApi ||
        (zone.effects && name === 'store.ts') ||
        zoneFiles.has(name) ||
        zone.holds.includes(name) ||
        zone.kinds.includes(name) ||
        ofTheWorkspace(tree, zone.path, name)
    );
}

function zones(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((path) => {
        const zone = tree.zones.get(path);
        if (zone === undefined || zone.program) {
            return [];
        }
        return entriesOf(tree, path)
            .filter((entry) => !declaredByZone(tree, zone, entry))
            .map((entry) => `${path}/${entry.name}: neither a brick nor a name its zone declares`);
    });
}

function parents(tree: Tree): readonly string[] {
    const held = [
        ...new Set(
            zonePaths(tree)
                .filter((path) => path.includes('/'))
                .map((path) => path.slice(0, path.lastIndexOf('/'))),
        ),
    ];
    return held.flatMap((parent) =>
        entriesOf(tree, parent)
            .filter((entry) => {
                const composed =
                    `${parent}/${entry.name}` === coreFile ||
                    (parent === 'core' && entry.name === marker);
                return (
                    !tree.zones.has(`${parent}/${entry.name}`) &&
                    entry.name !== 'README.md' &&
                    !composed &&
                    !ofTheWorkspace(tree, parent, entry.name)
                );
            })
            .map((entry) => `${parent}/${entry.name}: sits among zones and is not one`),
    );
}

function known(tree: Tree, brick: Brick, entry: Entry): boolean {
    if (brick.extension) {
        return extensionFacets.has(entry.name);
    }
    if (brick.zone === kernel) {
        return kernelFacets.has(entry.name) || (!entry.folder && isScript(entry.name));
    }
    if (tree.zones.get(brick.zone)?.program === true) {
        return programFacets.has(entry.name) || brick.faces.includes(entry.name);
    }
    return facets.has(entry.name);
}

function bricks(tree: Tree): readonly string[] {
    return brickPaths(tree).flatMap((path) => {
        const brick = tree.bricks.get(path);
        if (brick === undefined) {
            return [];
        }
        const named = entriesOf(tree, path)
            .filter((entry) => !known(tree, brick, entry))
            .map((entry) => `${path}/${entry.name}: not a name of the anatomy`);
        if (brick.zone === kernel) {
            return named;
        }
        const layered = entriesOf(tree, `${path}/internal`)
            .filter((entry) => !internalLayers.has(entry.name))
            .map((entry) => `${path}/internal/${entry.name}: not a layer`);
        const adapters = entriesOf(tree, `${path}/internal/infrastructure`)
            .filter((entry) => !entry.folder)
            .map(
                (entry) =>
                    `${path}/internal/infrastructure/${entry.name}: an adapter is a folder of the infrastructure layer`,
            );
        return [...named, ...layered, ...adapters];
    });
}

// invariant: every brick reads the same way: a contract, the layers of `internal/` with one folder per adapter, its
// proofs, and one composition file at its root; a brick of the kernel is its files beside one another.
export const anatomy: Rule = {
    check: (tree) => [...zones(tree), ...parents(tree), ...bricks(tree)],
    id: 'V-01',
    name: 'a brick holds only the names of the anatomy',
    protects: 'every brick reads the same way, in Go and in TypeScript',
};
