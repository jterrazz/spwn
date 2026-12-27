import type { Entry } from '../../__setup__/files.ts';
import { listOf, parsed } from './fields.ts';
import { factsOf } from './graph.ts';
import {
    brickPaths,
    coreFile,
    isScript,
    kernel,
    marker,
    proof,
    walk,
    within,
    zonePaths,
    zoneScripts,
} from './place.ts';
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

function entriesOf(tree: Tree, folder: string): readonly Entry[] {
    return tree.files.list(folder).filter((entry) => !artefact(entry.name));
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
        zone.domains.includes(name) ||
        ofTheWorkspace(tree, zone.path, name)
    );
}

function zones(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((path) => {
        const zone = tree.zones.get(path);
        if (zone === undefined || zone.program) {
            return [];
        }
        const inDomains = zone.domains.flatMap((domain) =>
            entriesOf(tree, `${path}/${domain}`)
                .map((entry) => `${domain}/${entry.name}`)
                .filter(
                    (name) => !tree.bricks.has(`${path}/${name}`) && !zone.kinds.includes(name),
                ),
        );
        return [
            ...entriesOf(tree, path)
                .filter((entry) => !declaredByZone(tree, zone, entry))
                .map((entry) => entry.name),
            ...inDomains,
        ].map((name) => `${path}/${name}: neither a brick nor a name its zone declares`);
    });
}

// value: the folder of the composition's proofs, beside the one file that composes the core.
const coreProofs = `${coreFile.slice(0, coreFile.lastIndexOf('/'))}/${marker}`;

// invariant: a folder of zones holds its zones, the folders of its zones, the other members of the workspace, and what
// the product declares beside them.
function parents(tree: Tree): readonly string[] {
    const beside = listOf(parsed(tree.files.read('product.yaml'))?.beside);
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
                const path = `${parent}/${entry.name}`;
                return (
                    !tree.zones.has(path) &&
                    !held.includes(path) &&
                    !beside.includes(path) &&
                    !tree.members.some((member) => member.folder === path) &&
                    entry.name !== 'README.md' &&
                    path !== coreFile &&
                    path !== coreProofs &&
                    !ofTheWorkspace(tree, parent, entry.name)
                );
            })
            .map((entry) => `${parent}/${entry.name}: sits among zones and is not one`),
    );
}

const ofTheCore = `${coreProofs} holds the proofs of ${coreFile} alone`;

const tests = /\.test\.[cm]?tsx?$/u;

function localImports(tree: Tree, file: string): readonly string[] {
    return factsOf(tree, file).edges.flatMap((edge) =>
        edge.target.kind === 'local' ? [edge.target.path] : [],
    );
}

// invariant: the folder of the composition's proofs holds a test that reaches the composed core through files of that
// folder, and the scripts those tests import there, and nothing else; no file of the product imports from it.
function composedProofs(tree: Tree): readonly string[] {
    const files = walk(tree, coreProofs, () => true);
    const scripts = files.filter((file) => isScript(file));
    const imports = new Map(scripts.map((file) => [file, localImports(tree, file)]));
    const inside = (file: string): readonly string[] =>
        (imports.get(file) ?? []).filter((path) => within(path, coreProofs));
    const reaches = (file: string, seen: Set<string>): boolean => {
        if (seen.has(file)) {
            return false;
        }
        seen.add(file);
        return (
            (imports.get(file) ?? []).includes(coreFile) ||
            inside(file).some((next) => reaches(next, seen))
        );
    };
    const served = new Set<string>();
    const serve = (file: string): void => {
        if (!served.has(file)) {
            served.add(file);
            for (const next of inside(file)) {
                serve(next);
            }
        }
    };
    for (const file of scripts.filter((one) => tests.test(one) && reaches(one, new Set()))) {
        serve(file);
    }
    const strays = files
        .filter((file) => !served.has(file))
        .map((file) => `${file}: no proof of ${coreFile}: ${ofTheCore}`);
    const product = [coreFile, ...zoneScripts(tree).filter((file) => !proof(tree, file))];
    const importers = product.flatMap((file) =>
        localImports(tree, file)
            .filter((path) => within(path, coreProofs))
            .map((path) => `${file}: imports ${path}: ${ofTheCore}`),
    );
    return [...strays, ...importers];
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
    check: (tree) => [...zones(tree), ...parents(tree), ...bricks(tree), ...composedProofs(tree)],
    id: 'V-01',
    name: 'a brick holds only the names of the anatomy',
    protects: 'every brick reads the same way',
};
