import { fieldOf, listOf, parsed, textOf } from '../fields.ts';
import type { Fields } from '../fields.ts';
import { brickPaths, kernel, within, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

const statuses = ['outline', 'living'];

const languages = ['go', 'typescript', 'swift', 'rust', 'shell', 'markdown'];

// value: the one way a unit says its home was a choice the owner has not confirmed.
const chair = 'chair, to confirm';

const rings = ['vocabulary', 'machinery'];

const states = ['running', 'being-made'];

// value: the state of a part whose home left the zones for the drafts, and the folder it lives under (PLAN-TS
// amendment 66, refined by BETA-CUT).
const drafted = 'drafted';
const drafts = '__drafts__';

const spaces = ['machine', 'agent', 'os'];

// value: what a README owes after its opening: what it owns and never does, the contract of an outline, or nothing.
type Form = 'bare' | 'bordered' | 'outlined';

function formOf(status: string, living: Form): Form {
    return status === 'outline' ? 'outlined' : living;
}

const contract = /^\n## Contract\n\n- Owns: [^\n]+\n- Imports: [^\n]+\n- Imported by: [^\n]+\n/u;

function list(words: readonly string[]): string {
    return `[${words.join(' ')}]`;
}

// value: what is wrong with a declaration every unit makes: its status, and who placed it.
function declared(file: string, status: string, decidedBy: string): readonly string[] {
    const said: string[] = [];
    if (!statuses.includes(status)) {
        said.push(`${file}: status "${status}" is not one of ${list(statuses)}`);
    }
    if (decidedBy !== '' && decidedBy !== chair) {
        said.push(
            `${file}: decided-by "${decidedBy}": a home the owner has not confirmed is said \`${chair}\``,
        );
    }
    return said;
}

function spoken(file: string, language: string): readonly string[] {
    return languages.includes(language)
        ? []
        : [`${file}: language "${language}" is not one of ${list(languages)}`];
}

function oneSentence(purpose: string): boolean {
    const end = purpose.endsWith('.') ? purpose.slice(0, -1) : purpose;
    return purpose !== '' && end !== purpose && !/[\n?!]/u.test(end) && !end.includes('. ');
}

function owing(dir: string, rest: string, owes: Form): readonly string[] {
    if (owes === 'bordered' && (!rest.includes('\n## Owns\n\n- ') || !rest.includes('\n## Never\n\n- '))) {
        return [
            `${dir}/README.md: does not say what it owns and what it never does, under \`## Owns\` and \`## Never\``,
        ];
    }
    if (owes === 'outlined' && !contract.test(rest)) {
        return [
            `${dir}/README.md: an outline says its contract in three lines, under \`## Contract\`: \`- Owns:\`, \`- Imports:\`, \`- Imported by:\``,
        ];
    }
    return [];
}

// invariant: a README opens with its title and its purpose. A zone and a living unit then say what they own and what
// they never do; an outline says its contract in three lines: what it owns, what it imports, what imports it.
function readme(tree: Tree, dir: string, title: string, purpose: string, owes: Form): readonly string[] {
    const said = oneSentence(purpose) ? [] : [`${dir}: its purpose is not one sentence`];
    const raw = tree.files.read(`${dir}/README.md`) ?? '';
    const opening = `# ${title}\n\n${purpose}\n`;
    if (!raw.startsWith(opening)) {
        return [...said, `${dir}/README.md: does not open with its title and its purpose, word for word`];
    }
    return [...said, ...owing(dir, raw.slice(opening.length), owes)];
}

function base(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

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
            ...readme(tree, path, path, textOf(fields.purpose), formOf(status, 'bordered')),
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
            : [`${file}: declares the program "${name}", and the product names its program "${textOf(product.program)}"`]),
        ...declared(file, textOf(fields.status), ''),
        ...spoken(file, textOf(fields.language)),
        ...readme(tree, path, path, textOf(fields.purpose), 'bordered'),
    ];
}

function extensionDescribed(tree: Tree, path: string): readonly string[] {
    const file = `${path}/extension.yaml`;
    const fields = parsed(tree.files.read(file)) ?? {};
    const status = textOf(fields.status);
    return [
        ...(textOf(fields.extension) === base(path)
            ? []
            : [`${file}: declares the extension "${textOf(fields.extension)}": run \`make generate\``]),
        ...declared(file, status, ''),
        ...readme(tree, path, base(path), textOf(fields.summary), formOf(status, 'bordered')),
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
            : [`${file}: a brick of the kernel, and only one, declares its ring, one of ${list(rings)}`]),
        ...readme(tree, path, name, textOf(fields.purpose), formOf(status, inKernel ? 'bare' : 'bordered')),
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

function facesDescribed(tree: Tree): readonly string[] {
    return brickPaths(tree)
        .filter((path) => tree.zones.get(path)?.program === true)
        .flatMap((program) =>
            [...(tree.bricks.get(program)?.faces ?? [])].toSorted().flatMap((face) => {
                const path = `${program}/${face}`;
                const file = `${path}/face.yaml`;
                const fields = parsed(tree.files.read(file)) ?? {};
                const name = textOf(fields.face);
                const status = textOf(fields.status);
                return [
                    ...(name === base(path) ? [] : [`${file}: declares the face "${name}"`]),
                    ...declared(file, status, textOf(fields['decided-by'])),
                    ...spoken(file, textOf(fields.language)),
                    ...readme(tree, path, name, textOf(fields.purpose), formOf(status, 'bordered')),
                ];
            }),
        );
}

function fieldsOfList(value: unknown): readonly Fields[] {
    return Array.isArray(value)
        ? value.flatMap((item: unknown) =>
              typeof item === 'object' && item !== null && !Array.isArray(item) ? [{ ...item }] : [],
          )
        : [];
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
    const declaredUnits = folders.toSorted().flatMap((path) => {
        const file = `${path}/unit.yaml`;
        const fields = parsed(tree.files.read(file)) ?? {};
        const name = textOf(fields.unit);
        const status = textOf(fields.status);
        return [
            ...(name === base(path) ? [] : [`${file}: declares the unit "${name}"`]),
            ...declared(file, status, textOf(fields['decided-by'])),
            ...readme(tree, path, name, textOf(fields.purpose), formOf(status, 'bare')),
        ];
    });
    return [...inline, ...declaredUnits];
}

function kindsDescribed(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((path) =>
        fieldsOfList(fieldOf(parsed(tree.files.read(`${path}/zone.yaml`)), 'kinds')).flatMap((kind) => {
            const name = textOf(kind.kind);
            const owner = textOf(kind.owner);
            return [
                ...(tree.bricks.has(owner)
                    ? []
                    : [`${path}/zone.yaml: the kind ${name} is read by "${owner}", which is no brick`]),
                ...declared(`${path}/zone.yaml: the kind ${name}`, textOf(kind.status), textOf(kind['decided-by'])),
                ...readme(tree, `${path}/${name}`, name, textOf(kind.purpose), 'bare'),
            ];
        }),
    );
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
        .filter((parent) => !(tree.files.read(`${parent}/README.md`) ?? '').startsWith(`# ${parent}\n\n`))
        .map((parent) => `${parent}/README.md: a folder of zones opens with its title and says what its zones are`);
}

function partsDescribed(tree: Tree, product: Fields): readonly string[] {
    const laws =
        tree.files.read(`${tree.laws}/README.md`) === undefined
            ? [`product.yaml: the laws live in ${tree.laws}, which holds no README`]
            : [];
    const parts = fieldsOfList(product.parts).flatMap((part) => {
        const name = textOf(part.name);
        const state = textOf(part.state);
        const space = textOf(part.space);
        if (state === drafted) {
            return [
                ...(spaces.includes(space)
                    ? []
                    : [`product.yaml: the part ${name} has state "${state}" in space "${space}"`]),
                ...listOf(part.home)
                    .filter((home) => !within(home, drafts))
                    .map(
                        (home) =>
                            `product.yaml: the part ${name} is drafted and lives in ${home}: a drafted part lives under \`${drafts}/\``,
                    ),
            ];
        }
        return [
            ...(states.includes(state) && spaces.includes(space)
                ? []
                : [`product.yaml: the part ${name} has state "${state}" in space "${space}"`]),
            ...listOf(part.home)
                .filter((home) => !tree.zones.has(home) && !tree.bricks.has(home))
                .map((home) => `product.yaml: the part ${name} lives in ${home}, which is no zone and no brick`),
        ];
    });
    return [...laws, ...parts];
}

// invariant: every zone, brick, extension, face, unit and kind says what it is in a declaration that holds a status
// of the closed list and a README that opens with its title and its one-sentence purpose, word for word, then says
// what it owns and never does, or its contract as an outline; the laws hold a README, and every part of the product
// lives in a zone or a brick, in a state and a space of the closed lists.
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
