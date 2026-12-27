import { listOf, parsed, textOf } from '../fields.ts';
import { isScript, kernel, walk, zoneOf, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { localImports } from './zones.ts';

// value: the three spaces of the product, the one that leans on nothing first: a space leans on the ones before it.
const threeSpaces = ['machine', 'agent', 'os'];

// value: the brick of the OS space an agent asks where it works, and the space it never leans on in return.
const askedProject = 'packages/core/os/project';
const agentSpace = 'packages/core/agent';

// value: what names the agents' own layout in a project: their folder, `agents/` at a project's root or below a
// project's folder, or the word `"agents"` as a value, never a key, and the prompt's file.
const agentsLayout =
    /(?:^|[^/\w.-])agents\/|(?:^|[^.\w-])[\w-]+\/agents\/|(?:^|[^:\w])"agents"(?:[^:]|$)|SOUL\.md/mu;

const never = 'the agents ask the project where they work, and the project never asks for agents';

function placed(tree: Tree, held: Map<string, string>): readonly string[] {
    const said: string[] = [];
    for (const path of zonePaths(tree)) {
        const { space = '' } = tree.zones.get(path) ?? {};
        if (space === '') {
            continue;
        }
        const other = held.get(space);
        if (!threeSpaces.includes(space)) {
            said.push(
                `${path}/zone.yaml: space "${space}" is not one of [${threeSpaces.join(' ')}]`,
            );
        } else if (other !== undefined) {
            said.push(`${path}/zone.yaml: the space ${space} is already ${other}`);
        } else if (path !== `packages/core/${space}`) {
            said.push(`${path}/zone.yaml: the space ${space} lives in packages/core/${space}`);
        }
        held.set(space, path);
        said.push(...leaning(tree, path, space));
    }
    return said;
}

function leaning(tree: Tree, path: string, space: string): readonly string[] {
    return (tree.zones.get(path)?.imports ?? []).flatMap((imported) => {
        const below = tree.zones.get(imported)?.space ?? '';
        return below !== '' && threeSpaces.indexOf(below) >= threeSpaces.indexOf(space)
            ? [
                  `${path}/zone.yaml: imports ${imported}: the spaces lean one way, ${threeSpaces.join(' <- ')}, and the space ${space} never leans on the space ${below}`,
              ]
            : [];
    });
}

function standing(tree: Tree): readonly string[] {
    const under = new Set([kernel]);
    for (const path of zonePaths(tree)) {
        const zone = tree.zones.get(path);
        if (zone?.api === true) {
            under.add(path);
        }
        if (zone !== undefined && zone.space !== '') {
            for (const imported of zone.imports.filter(
                (name) => (tree.zones.get(name)?.space ?? '') === '',
            )) {
                under.add(imported);
            }
        }
    }
    return zonePaths(tree).flatMap((path) => {
        const zone = tree.zones.get(path);
        if (zone === undefined || !under.has(path) || zone.space !== '') {
            return [];
        }
        return zone.imports
            .filter((imported) => (tree.zones.get(imported)?.space ?? '') !== '')
            .map(
                (imported) =>
                    `${path}/zone.yaml: imports ${imported}, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space`,
            );
    });
}

// invariant: the project is asked by the agents and never asks back: it needs no brick of the Agent space and no file
// of it imports one, and no file of it names the agents' folder or an agent's prompt.
function unasked(tree: Tree): readonly string[] {
    const needs = (tree.bricks.get(askedProject)?.needs ?? [])
        .filter((need) => zoneOf(tree, need) === agentSpace)
        .map((need) => `${askedProject}: needs ${need}: ${never}`);
    const imports = walk(tree, askedProject, isScript).flatMap((file) =>
        localImports(tree, file)
            .filter((inside) => zoneOf(tree, inside) === agentSpace)
            .map((inside) => `${file}: imports ${inside}: ${never}`),
    );
    const named = walk(tree, askedProject, () => true).flatMap((file) => {
        const laid = agentsLayout.exec(tree.files.read(file) ?? '');
        return laid === null
            ? []
            : [
                  `${file}: names ${laid[0].trim()}: how the agents are laid out in a project is the Agent space's alone, and the project is handed its agents at the composition`,
              ];
    });
    return [...needs, ...imports, ...named];
}

// value: the spaces the product declares drafted: a part of `product.yaml` of that space whose state is `drafted` and
// whose home names `__drafts__/outline/core/<space>`, a folder the tree holds, by the zone declaration it keeps there.
function drafted(tree: Tree): ReadonlySet<string> {
    const parts = parsed(tree.files.read('product.yaml'))?.parts;
    return new Set(
        (Array.isArray(parts) ? parts : []).flatMap((part: unknown) => {
            const fields = typeof part === 'object' && part !== null ? part : {};
            const space = textOf(Reflect.get(fields, 'space'));
            const home = listOf(Reflect.get(fields, 'home'));
            return textOf(Reflect.get(fields, 'state')) === 'drafted' &&
                home.includes(`__drafts__/outline/core/${space}`) &&
                tree.files.read(`__drafts__/outline/core/${space}/zone.yaml`) !== undefined
                ? [space]
                : [];
        }),
    );
}

export const spaces: Rule = {
    check(tree) {
        const held = new Map<string, string>();
        const said = [...placed(tree, held), ...standing(tree)];
        const saved = drafted(tree);
        for (const space of threeSpaces.filter((name) => !held.has(name) && !saved.has(name))) {
            said.push(
                `product.yaml: the space ${space} is no zone and not drafted: the core is the kernel, the two APIs and the three spaces, packages/core/${space} among them, or a part of that space drafted with its home in __drafts__/outline/core/${space}`,
            );
        }
        return [...said, ...unasked(tree)];
    },
    id: 'I-13',
    name: 'the three spaces lean one way',
    protects:
        'the product is three spaces, Machine, Agent and OS, each a zone of the core or drafted, its home in the drafts of the core: Agent may lean on Machine and OS on both, never the reverse, and what they stand on imports none of them; the project, which the agents ask where they work, never asks for agents and never names how they are laid out: it is handed them at the composition',
};
