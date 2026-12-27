import { fieldOf, listOf, parsed, textOf } from '../fields.ts';
import type { Fields } from '../fields.ts';
import { brickPaths, kernel, within, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { base, declared, fieldsOfList, formOf, list, readme, rings, spoken } from './readme.ts';

const states = new Set(['running', 'being-made']);

// value: the state of a part whose home left the zones for the drafts, and the folder it lives under.
const drafted = 'drafted';
const drafts = '__drafts__';

const spaces = new Set(['machine', 'agent', 'os']);

function zonesDescribed(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((path) => {
        if (tree.zones.get(path)?.program === true) {
            return [];
        }
        const fields = parsed(tree.files.read(`${path}/zone.yaml`)) ?? {};
        const file = `${path}/zone.yaml`;
        const named = textOf(fields.zone);
        const status = textOf(fields.status) === '' ? 'living' : textOf(fields.status);
        return [
            ...(named === path ? [] : [`${file}: declares the zone "${named}"`]),
            ...declared(file, status, textOf(fields['decided-by'])),
            ...readme(tree, {
                dir: path,
                owes: formOf(status, 'bordered'),
                purpose: textOf(fields.purpose),
                title: path,
            }),
        ];
    });
}

function programDescribed(tree: Tree, path: string, product: Fields): readonly string[] {
    const file = `${path}/program.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const name = textOf(fields.program);
    return [
        ...(name === textOf(product.program)
            ? []
            : [
                  `${file}: declares the program "${name}", and the product names its program "${textOf(product.program)}"`,
              ]),
        ...declared(file, textOf(fields.status), ''),
        ...spoken(file, textOf(fields.language)),
        ...readme(tree, {
            dir: path,
            owes: 'bordered',
            purpose: textOf(fields.purpose),
            title: path,
        }),
    ];
}

function extensionDescribed(tree: Tree, path: string): readonly string[] {
    const file = `${path}/extension.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const status = textOf(fields.status);
    return [
        ...(textOf(fields.extension) === base(path)
            ? []
            : [
                  `${file}: declares the extension "${textOf(fields.extension)}": run \`make generate\``,
              ]),
        ...declared(file, status, ''),
        ...readme(tree, {
            dir: path,
            owes: formOf(status, 'bordered'),
            purpose: textOf(fields.summary),
            title: base(path),
        }),
    ];
}

function brickDescribed(tree: Tree, path: string): readonly string[] {
    const file = `${path}/brick.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const name = textOf(fields.brick);
    const inKernel = tree.bricks.get(path)?.zone === kernel;
    const status = textOf(fields.status);
    return [
        ...(name === base(path) ? [] : [`${file}: declares the brick "${name}"`]),
        ...declared(file, status, textOf(fields['decided-by'])),
        ...spoken(file, textOf(fields.language)),
        ...(inKernel === rings.includes(textOf(fields.ring))
            ? []
            : [
                  `${file}: a brick of the kernel, and only one, declares its ring, one of ${list(rings)}`,
              ]),
        ...readme(tree, {
            dir: path,
            owes: formOf(status, inKernel ? 'bare' : 'bordered'),
            purpose: textOf(fields.purpose),
            title: name,
        }),
    ];
}

function bricksDescribed(tree: Tree, product: Fields): readonly string[] {
    return brickPaths(tree).flatMap((path) => {
        if (tree.zones.get(tree.bricks.get(path)?.zone ?? '')?.program === true) {
            return programDescribed(tree, path, product);
        }
        return tree.bricks.get(path)?.extension === true
            ? extensionDescribed(tree, path)
            : brickDescribed(tree, path);
    });
}

function faceDescribed(tree: Tree, path: string): readonly string[] {
    const file = `${path}/face.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const name = textOf(fields.face);
    const status = textOf(fields.status);
    return [
        ...(name === base(path) ? [] : [`${file}: declares the face "${name}"`]),
        ...declared(file, status, textOf(fields['decided-by'])),
        ...spoken(file, textOf(fields.language)),
        ...readme(tree, {
            dir: path,
            owes: formOf(status, 'bordered'),
            purpose: textOf(fields.purpose),
            title: name,
        }),
    ];
}

function facesDescribed(tree: Tree): readonly string[] {
    return brickPaths(tree)
        .filter((path) => tree.zones.get(path)?.program === true)
        .flatMap((program) =>
            [...(tree.bricks.get(program)?.faces ?? [])]
                .toSorted()
                .flatMap((face) => faceDescribed(tree, `${program}/${face}`)),
        );
}

function unitDescribed(tree: Tree, path: string): readonly string[] {
    const file = `${path}/unit.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const name = textOf(fields.unit);
    const status = textOf(fields.status);
    return [
        ...(name === base(path) ? [] : [`${file}: declares the unit "${name}"`]),
        ...declared(file, status, textOf(fields['decided-by'])),
        ...readme(tree, {
            dir: path,
            owes: formOf(status, 'bare'),
            purpose: textOf(fields.purpose),
            title: name,
        }),
    ];
}

function unitsDescribed(tree: Tree, product: Fields): readonly string[] {
    const inline = fieldsOfList(product.units).flatMap((unit) => {
        const path = textOf(unit.unit);
        const status = textOf(unit.status);
        return [
            ...declared(`product.yaml: the unit ${path}`, status, textOf(unit['decided-by'])),
            ...(status === 'living' && tree.files.list(path).length === 0
                ? [`product.yaml: the unit ${path} is declared living, and is no folder`]
                : []),
        ];
    });
    const folders = listOf(product.beside).flatMap((folder) =>
        tree.files
            .list(folder)
            .filter((entry) => entry.folder)
            .map((entry) => `${folder}/${entry.name}`)
            .filter((path) => tree.files.read(`${path}/unit.yaml`) !== undefined),
    );
    return [...inline, ...folders.toSorted().flatMap((path) => unitDescribed(tree, path))];
}

function kindDescribed(tree: Tree, zone: string, kind: Fields): readonly string[] {
    const name = textOf(kind.kind);
    const domain = textOf(kind.domain);
    const owner = textOf(kind.owner);
    return [
        ...(tree.bricks.has(owner)
            ? []
            : [`${zone}/zone.yaml: the kind ${name} is read by "${owner}", which is no brick`]),
        ...declared(
            `${zone}/zone.yaml: the kind ${name}`,
            textOf(kind.status),
            textOf(kind['decided-by']),
        ),
        ...readme(tree, {
            dir: `${zone}/${domain}/${name}`,
            owes: 'bare',
            purpose: textOf(kind.purpose),
            title: name,
        }),
    ];
}

function kindsDescribed(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((zone) => {
        const fields = parsed(tree.files.read(`${zone}/zone.yaml`));
        return fieldsOfList(fieldOf(fields, 'kinds')).flatMap((kind) =>
            kindDescribed(tree, zone, kind),
        );
    });
}

function parentsDescribed(tree: Tree): readonly string[] {
    const parents = [
        ...new Set(
            zonePaths(tree)
                .filter((path) => path.includes('/'))
                .map((path) => path.slice(0, path.lastIndexOf('/'))),
        ),
    ];
    return parents
        .filter(
            (parent) =>
                !(tree.files.read(`${parent}/README.md`) ?? '').startsWith(`# ${parent}\n\n`),
        )
        .map(
            (parent) =>
                `${parent}/README.md: a folder of zones opens with its title and says what its zones are`,
        );
}

function partDescribed(tree: Tree, part: Fields): readonly string[] {
    const name = textOf(part.name);
    const state = textOf(part.state);
    const space = textOf(part.space);
    const known = state === drafted || states.has(state);
    const homes =
        state === drafted
            ? listOf(part.home)
                  .filter((home) => !within(home, drafts))
                  .map(
                      (home) =>
                          `product.yaml: the part ${name} is drafted and lives in ${home}: a drafted part lives under \`${drafts}/\``,
                  )
            : listOf(part.home)
                  .filter((home) => !tree.zones.has(home) && !tree.bricks.has(home))
                  .map(
                      (home) =>
                          `product.yaml: the part ${name} lives in ${home}, which is no zone and no brick`,
                  );
    return [
        ...(known && spaces.has(space)
            ? []
            : [`product.yaml: the part ${name} has state "${state}" in space "${space}"`]),
        ...homes,
    ];
}

function partsDescribed(tree: Tree, product: Fields): readonly string[] {
    const laws =
        tree.files.read(`${tree.laws}/README.md`) === undefined
            ? [`product.yaml: the laws live in ${tree.laws}, which holds no README`]
            : [];
    return [...laws, ...fieldsOfList(product.parts).flatMap((part) => partDescribed(tree, part))];
}

// invariant: every zone, brick, extension, face, unit and kind says what it is in a declaration that holds a status
// of the closed list and a README that opens with its title and its one-sentence purpose, word for word, then says
// what it owns and never does, or its contract as an outline; the laws hold a README, and every part of the product
// lives in a zone or a brick, in a state and a space of the closed lists, or drafted under `__drafts__/`.
export const described: Rule = {
    check(tree) {
        const product = parsed(tree.files.read('product.yaml')) ?? {};
        return [
            ...zonesDescribed(tree),
            ...bricksDescribed(tree, product),
            ...facesDescribed(tree),
            ...unitsDescribed(tree, product),
            ...kindsDescribed(tree),
            ...parentsDescribed(tree),
            ...partsDescribed(tree, product),
        ];
    },
    id: 'D-01',
    name: 'a folder is its README and its declaration',
    protects:
        'a reader learns what a unit is for from one sentence, and the sentence cannot drift from the declaration',
};
