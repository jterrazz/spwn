import { listOf, parsed, textOf } from '../fields.ts';
import type { Fields } from '../fields.ts';
import { brickOf, extensions, walk, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import { artefact } from '../tree.ts';
import type { Tree } from '../tree.ts';
import { entries } from './configured.ts';

function lastOf(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

function folderOf(path: string): string {
    return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

function listed(
    tree: Tree,
    folder: string,
): readonly { readonly folder: boolean; readonly name: string }[] {
    return tree.files.list(folder).filter((entry) => !artefact(entry.name));
}

// value: every folder of a kind of a source: the store's, and the ones an extension ships for a kind it owns.
function kindPaths(tree: Tree): readonly string[] {
    return [
        ...zonePaths(tree).flatMap((zone) =>
            (tree.zones.get(zone)?.kinds ?? []).map((kind) => `${zone}/${kind}`),
        ),
        ...extensions(tree).flatMap((extension) =>
            listed(tree, `${extension}/store`).map((kind) => `${extension}/store/${kind.name}`),
        ),
    ];
}

// value: every entry of a source, by its path without `.yaml`.
export function entryPaths(tree: Tree): readonly string[] {
    return kindPaths(tree).flatMap((kind) =>
        listed(tree, kind)
            .filter((entry) => !entry.folder && entry.name.endsWith('.yaml'))
            .map((entry) => `${kind}/${entry.name.slice(0, -'.yaml'.length)}`),
    );
}

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: a document read as the oracle reads it loosely: its fields, or none when it is empty or no mapping.
function documentOf(text: string | undefined): Fields | undefined {
    if (text === undefined || text === '') {
        return undefined;
    }
    try {
        const value: unknown = Bun.YAML.parse(text);
        return isFields(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

// value: the kinds the store no longer has, each with the words of its refusal.
const retiredKinds: Readonly<Record<string, string>> = {
    kit: 'a kit is a plugin pack now: write `kind: pack`, in `packs/`',
};

function entryDeclared(tree: Tree, kindPath: string, name: string): readonly string[] {
    const file = `${kindPath}/${name}.yaml`;
    const entry = documentOf(tree.files.read(file));
    if (entry === undefined) {
        return [`${file}: it is no document`];
    }
    const kind = textOf(entry.kind);
    const said = Object.hasOwn(retiredKinds, kind) ? retiredKinds[kind] : undefined;
    const base = lastOf(kindPath);
    return [
        ...(said === undefined
            ? base === kind || base === `${kind}s`
                ? []
                : [`${file}: an entry declares its own kind, the one of its folder`]
            : [`${file}: \`kind: ${kind}\` is no kind now: ${said}`]),
        ...('name' in entry
            ? [
                  `${file}: \`name\` is no key of an entry: it is named by its file, so remove the line`,
              ]
            : []),
    ];
}

function shipped(tree: Tree, extension: string): readonly string[] {
    const kinds = listOf(parsed(tree.files.read(`${extension}/extension.yaml`))?.kinds);
    return listed(tree, `${extension}/store`)
        .filter((kind) => !kinds.includes(kind.name))
        .map(
            (kind) =>
                `${extension}/store/${kind.name}: an extension ships entries of the kinds it declares alone`,
        );
}

function stored(tree: Tree): readonly string[] {
    return [
        ...extensions(tree).flatMap((extension) => shipped(tree, extension)),
        ...kindPaths(tree).flatMap((kindPath) =>
            listed(tree, kindPath).flatMap((entry) => {
                if (entry.folder) {
                    return tree.files.read(`${kindPath}/${entry.name}.yaml`) === undefined
                        ? [
                              `${kindPath}/${entry.name}: an entry is one file, \`${lastOf(kindPath)}/<name>.yaml\`, and a folder only carries the files of the entry named like it`,
                          ]
                        : [];
                }
                if (entry.name === 'README.md') {
                    return [];
                }
                if (!entry.name.endsWith('.yaml')) {
                    return [
                        `${kindPath}/${entry.name}: a kind holds its entries, \`<name>.yaml\`, and its README alone`,
                    ];
                }
                return entryDeclared(tree, kindPath, entry.name.slice(0, -'.yaml'.length));
            }),
        ),
    ];
}

// invariant: everything installable by name is one file, `<kind>/<name>.yaml`, named by its file and declaring its
// kind alone, of a kind its source lists; a folder beside it only carries its files.
export const entriesDeclared: Rule = {
    check: stored,
    id: 'S-01',
    name: 'the store is entries, each declared',
    protects:
        'everything installable by name is one file, `<kind>/<name>.yaml`, named by its file and declaring its kind alone, of a kind the source lists; a folder beside it only carries its files, and a word the store no longer has is refused with the one it became',
};

// value: the sizes of the store, and what each may name: the source it reaches, by the key that names it.
const nesting: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    images: {},
    packs: { plugins: 'plugins' },
    plugins: { requires: 'plugins' },
    templates: { image: 'images', packs: 'packs' },
};

const shippedName = '@spwn/';

function namedBy(document: Fields | undefined): Readonly<Record<string, readonly string[]>> {
    const image = textOf(document?.image);
    return {
        image: image === '' ? [] : [image],
        packs: listOf(document?.packs),
        plugins: listOf(document?.plugins),
        requires: listOf(document?.requires),
    };
}

function nested(tree: Tree): readonly string[] {
    const known = entryPaths(tree);
    return known.flatMap((entryPath) => {
        const source = folderOf(entryPath);
        const size = lastOf(source);
        const allowed = Object.hasOwn(nesting, size) ? nesting[size] : undefined;
        if (
            allowed === undefined ||
            tree.bricks.get(brickOf(tree, entryPath))?.extension === true
        ) {
            return [];
        }
        const named = namedBy(documentOf(tree.files.read(`${entryPath}.yaml`)));
        return ['image', 'packs', 'plugins', 'requires'].flatMap((key) =>
            (named[key] ?? []).flatMap((reference) => {
                const below = Object.hasOwn(allowed, key) ? allowed[key] : undefined;
                if (below === undefined) {
                    return [
                        `${entryPath}: names ${reference} under \`${key}\`, which an entry of ${size} never does: a template names an image and packs, a pack names plugins, a plugin names the plugins it requires`,
                    ];
                }
                if (!reference.startsWith(shippedName)) {
                    return [
                        `${entryPath}: names ${reference} under \`${key}\`, which is a file of the owner: what ships names what ships, \`'${shippedName}${lastOf(reference)}'\``,
                    ];
                }
                const target = `${folderOf(source)}/${below}`;
                return known.includes(`${target}/${reference.slice(shippedName.length)}`)
                    ? []
                    : [
                          `${entryPath}: names ${reference} under \`${key}\`, which is no entry of ${target}`,
                      ];
            }),
        );
    });
}

// invariant: the store nests one way: an entry names only what its size may name, and every name it gives is
// `@spwn/<name>` of an entry of the source below.
export const nestedOneWay: Rule = {
    check: nested,
    id: 'S-02',
    name: 'the store nests one way',
    protects:
        "the four sizes of the store are read alone and compose upward: an image, a plugin, a plugin pack of plugins, a template of an image and packs; nothing names what is above it, or beside it but a plugin it requires, and every name it gives says it ships with Spwn, `'@spwn/<name>'`, since a bare name is always a file of the owner",
};

// value: every name a plugin of the store gives a machine, its own and each command it provides, with the plugin.
function given(tree: Tree): ReadonlyMap<string, string> {
    const had = new Map<string, string>();
    for (const entry of entries(tree)) {
        const provides = listOf(parsed(tree.files.read(`${entry}.yaml`))?.provides);
        for (const name of [...provides, lastOf(entry)]) {
            had.set(name, entry);
        }
    }
    return had;
}

function features(tree: Tree): readonly string[] {
    const had = given(tree);
    return extensions(tree).flatMap((extension) => {
        const entry = had.get(lastOf(extension));
        return entry === undefined
            ? []
            : [
                  `${extension}: has the name of what the plugin ${entry} gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store`,
              ];
    });
}

// invariant: no extension has the name of a plugin of the store, or of a command a plugin provides.
export const featured: Rule = {
    check: features,
    id: 'V-04',
    name: 'an extension is a feature, never a thing a machine can have',
    protects:
        'the list of extensions stays the short list of what spwn can do: an app, a setting or a skill is held by a plugin of the store',
};

const claimsLockdown = /^lockdown\s*:/mu;

// invariant: every document under a zone's `images`, at any depth, is read, as the oracle walks the folder.
function lockdowns(tree: Tree): readonly string[] {
    return zonePaths(tree).flatMap((zone) =>
        walk(tree, `${zone}/images`, (path) => path.endsWith('.yaml'))
            .filter((file) => claimsLockdown.test(tree.files.read(file) ?? ''))
            .map(
                (file) =>
                    `${file}: says \`lockdown\`: the proof of lockdown is the hypervisor's, and the document of an image never claims it`,
            ),
    );
}

// invariant: a guest that is not locked down never runs on the network: the brick that starts a machine proves it,
// and no document of an image claims it.
export const lockdown: Rule = {
    check: lockdowns,
    id: 'S-07',
    name: "the proof of lockdown is the hypervisor's",
    protects:
        'a guest that is not locked down never runs on the network: the proof is given by the brick that starts a machine, and the document of an image never claims it',
};
