import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import { exportsOf, memberOf } from '../members.ts';
import type { Member } from '../members.ts';
import {
    api,
    brickOf,
    coreFile,
    isScript,
    kernel,
    proof,
    underSpecs,
    walk,
    within,
    zoneOf,
    zonePaths,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Brick, Tree } from '../tree.ts';

const contractAlone = 'a brick reaches another through its contract alone';

// value: the file a brick is composed in: an extension's one value, or a brick's composition.
function compositionOf(tree: Tree, brick: string): string {
    return tree.bricks.get(brick)?.extension === true ? 'extension.ts' : 'composition.ts';
}

function reached(tree: Tree, file: string, home: string, inside: string): string | undefined {
    const owner = brickOf(tree, inside);
    const from = tree.bricks.get(home);
    const target = tree.bricks.get(owner);
    if (
        from === undefined ||
        target === undefined ||
        owner === home ||
        from.extension ||
        target.extension
    ) {
        return undefined;
    }
    if (!from.needs.includes(owner)) {
        return `${file}: imports ${owner}, which ${home}/${from.declaration} does not need`;
    }
    return target.zone === kernel ? undefined : doorOf(tree, file, from, inside);
}

// value: the one contract folder of a brick: `package/contract` when its workspace package is its `package/` folder,
// value: which a package import alone reaches, and `contract` for every other.
function contractOf(tree: Tree, owner: string): string {
    return tree.members.some((member) => member.folder === `${owner}/package`)
        ? 'package/contract'
        : 'contract';
}

// value: what a brick that needs another says of the door it reaches it by, `reach` the file it imports: a contract,
// the proofs, or the composition root a program or the brick that composes its zone lists.
function doorOf(tree: Tree, file: string, from: Brick, reach: string): string | undefined {
    const owner = brickOf(tree, reach);
    const door = reach.slice(owner.length + 1);
    if (!door.includes('/')) {
        const lists = tree.zones.get(from.zone)?.program === true || from.composes;
        return lists
            ? undefined
            : `${file}: imports the composition root of ${owner}, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract`;
    }
    const testOnly = underSpecs(door) || within(door, '__tests__');
    return door.slice(0, door.lastIndexOf('/')) === contractOf(tree, owner) ||
        (testOnly && proof(tree, file))
        ? undefined
        : `${file}: imports ${owner}/${door}: ${contractAlone}`;
}

// invariant: a member is left by a package import alone, so that what another zone reaches is what its package
// exports; a relative path that lands in another member goes around the exports.
function crossed(tree: Tree, file: string, edge: Edge): string | undefined {
    if (edge.target.kind === 'unexported') {
        return `${file}: imports ${edge.specifier}, which ${edge.target.member} does not export`;
    }
    if (edge.target.kind !== 'local') {
        return undefined;
    }
    const to = memberOf(tree, edge.target.path);
    const from = memberOf(tree, file);
    if (to === undefined || to === from) {
        return undefined;
    }
    if (proof(tree, edge.target.path) && !proof(tree, file)) {
        return `${file}: imports ${edge.target.path}, under the specs of ${to.folder}: a file of a product never reaches the proofs of another member`;
    }
    return edge.specifier.startsWith('.')
        ? `${file}: imports ${edge.target.path} by its path, out of ${from?.folder ?? 'every member'}: another member is reached by its package`
        : undefined;
}

// value: whether a file is the `store.ts` of a zone that holds no brick, which lists its effects.
function listsEffects(tree: Tree, folder: string, path: string): boolean {
    return (
        path === `${folder}/store.ts` &&
        ![...tree.bricks.values()].some((held) => held.zone === folder)
    );
}

function imported(tree: Tree): readonly string[] {
    const laws = tree.laws === '' ? [] : walk(tree, tree.laws, isScript);
    return [...zoneScripts(tree), ...laws].flatMap((file) => {
        const home = brickOf(tree, file);
        return factsOf(tree, file).edges.flatMap((edge) => {
            const across = crossed(tree, file, edge);
            const through =
                edge.target.kind === 'local' && home !== ''
                    ? reached(tree, file, home, edge.target.path)
                    : undefined;
            return [across, through].filter((said): said is string => said !== undefined);
        });
    });
}

function publicZoneFile(tree: Tree, path: string): boolean {
    const folder = path.slice(0, path.lastIndexOf('/'));
    const zone = tree.zones.get(folder);
    return (
        zone?.api === true ||
        folder === api ||
        (zone?.effects === true && listsEffects(tree, folder, path))
    );
}

// value: whether a file may be what a zone hands the others: a contract or a composition of a brick, a brick of the
// kernel, a file of an API, the one `store.ts` of a zone of effects, which lists them, the composed core, or what a
// proof of another zone runs.
function handed(tree: Tree, path: string): boolean {
    const brick = brickOf(tree, path);
    if (path === coreFile || underSpecs(path) || within(path, `${zoneOf(tree, path)}/__tests__`)) {
        return true;
    }
    if (brick === '') {
        return publicZoneFile(tree, path);
    }
    const door = path.slice(brick.length + 1);
    return (
        tree.bricks.get(brick)?.zone === kernel ||
        door === compositionOf(tree, brick) ||
        door.slice(0, door.lastIndexOf('/')) === 'contract'
    );
}

function targets(tree: Tree, member: Member, target: string): readonly string[] {
    const path = `${member.folder}/${target.replace(/^\.\//u, '')}`;
    if (!path.includes('*')) {
        return [path];
    }
    const [prefix = '', suffix = ''] = path.split('*');
    return walk(tree, member.folder, (file) => file.startsWith(prefix) && file.endsWith(suffix));
}

// value: the members whose folder is a zone or holds zones: the packages the zones are handed to one another by.
function zonal(tree: Tree): readonly Member[] {
    return tree.members.filter((member) =>
        zonePaths(tree).some(
            (zone) => zone === member.folder || zone.startsWith(`${member.folder}/`),
        ),
    );
}

function exportedOnly(tree: Tree): readonly string[] {
    return zonal(tree).flatMap((member) =>
        exportsOf(member).flatMap(([, target]) =>
            targets(tree, member, target)
                .filter(
                    (path) => isScript(path) && zoneOf(tree, path) !== '' && !handed(tree, path),
                )
                .map(
                    (path) =>
                        `${member.folder}/package.json: exports ./${path.slice(member.folder.length + 1)}: a zone exports the contracts and the compositions of its bricks alone`,
                ),
        ),
    );
}

export const throughContracts: Rule = {
    check: (tree) => [...exportedOnly(tree), ...imported(tree)],
    id: 'I-04',
    name: 'a brick reaches another through its contract, and only if it needs it',
    protects:
        "a brick can change everything behind its contract without breaking a neighbour, and its declaration tells the truth about what it depends on; a zone hands the others its contracts and compositions alone, through its package's exports",
};
