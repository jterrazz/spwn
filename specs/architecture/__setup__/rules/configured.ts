import { channels } from '../../../../core/kernel/program/channels.ts';
import { folder } from '../../../../core/kernel/program/typed.ts';
import { table } from '../channels.ts';
import { listOf, parsed, textOf } from '../fields.ts';
import { extensions, kernel, zoneOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import { productFiles } from '../syntax.ts';
import type { Tree } from '../tree.ts';

function manifestOf(tree: Tree, extension: string): Readonly<Record<string, unknown>> {
    return parsed(tree.files.read(`${extension}/extension.yaml`)) ?? {};
}

// value: each document of the store's kinds, by its path without `.yaml`: `store/plugins/timezone`.
export function entries(tree: Tree): readonly string[] {
    return [...tree.zones.values()].flatMap((zone) =>
        zone.kinds.flatMap((kind) =>
            tree.files
                .list(`${zone.path}/${kind}`)
                .filter((entry) => !entry.folder && entry.name.endsWith('.yaml'))
                .map((entry) => `${zone.path}/${kind}/${entry.name.slice(0, -'.yaml'.length)}`),
        ),
    );
}

function settingsOf(tree: Tree, entry: string): readonly string[] {
    const settings = parsed(tree.files.read(`${entry}.yaml`))?.settings;
    return Array.isArray(settings)
        ? settings.map((setting: unknown) =>
              textOf(
                  typeof setting === 'object' && setting !== null
                      ? Reflect.get(setting, 'name')
                      : undefined,
              ),
          )
        : [];
}

function configured(tree: Tree): readonly string[] {
    const owners = new Map<string, string>();
    for (const entry of entries(tree)) {
        for (const setting of settingsOf(tree, entry)) {
            owners.set(setting, `the setting ${setting} of ${entry}`);
        }
    }
    for (const extension of extensions(tree)) {
        for (const key of listOf(manifestOf(tree, extension).keys)) {
            owners.set(key, `the Machinefile key of ${extension}`);
        }
    }
    return extensions(tree).flatMap((extension) =>
        listOf(manifestOf(tree, extension).configuration).flatMap((key) => {
            const other = owners.get(key);
            return other === undefined
                ? []
                : [
                      `${extension}/extension.yaml: the configuration key ${key} has the name of ${other}: how the program runs is neither a state of a machine nor what a machine should be`,
                  ];
        }),
    );
}

// invariant: a key of the configuration says how the program runs, a setting what state a machine of the owner is
// in, a key of a Machinefile what a machine should be: no name is two of them.
export const keyed: Rule = {
    check: configured,
    id: 'K-02',
    name: 'a configuration key is no setting and no key of a Machinefile',
    protects:
        "how the PROGRAM runs is kept apart, by name, from a state of the owner's machine and from what a machine should be",
};

// value: a folder named under a root the system gives, the name of the folder caught; one of the system's own; the
// ways of asking the system where those roots are; the brick that names the leaf and its roots.
const rootedPath =
    /(?:\.config|\.local\/share|\.local\/state|\.cache|Library\/Application Support|Library\/Caches|Library\/Preferences|Library\/Logs)\/(?<name>[A-Za-z0-9_.-]+)/gu;
const systemsOwn = 'com.apple.';
const rootAsked =
    /\bhomedir\b|\buserInfo\b|\bXDG_[A-Z_]+\b|\bjoin\([^)\n]*['"`](?:\.config|\.local|\.cache|Library)['"`]/u;
const leafOwner = `${kernel}/configuration`;
const leafWriter = `${kernel}/program`;
const leafName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

function owned(file: string, owner: string): boolean {
    return file.startsWith(`${owner}/`);
}

// invariant: a sentence of a contract shows the folder of the state as the release has it, a mark `typed` fills with the
// one of the program that is running, so it is a word shown and never a path opened.
function namedFolders(file: string, text: string, leaf: string): readonly string[] {
    const named = file.includes('/contract/') ? text.replaceAll(folder, '') : text;
    return [...named.matchAll(rootedPath)]
        .filter((found) => {
            const name = found.groups?.name ?? '';
            return name !== leaf && !name.startsWith(systemsOwn);
        })
        .map(
            (found) =>
                `${file}: names the folder ${found[0]}: the program keeps its files under the one leaf \`${leaf}\`, and under nothing else of the roots the system gives it`,
        );
}

function rooted(tree: Tree, file: string, leaf: string): readonly string[] {
    const text = tree.files.read(file) ?? '';
    const asked = rootAsked.exec(text)?.[0];
    const askedHere = asked !== undefined && !owned(file, leafOwner);
    const writesLeaf =
        new RegExp(`['"\`]${leaf}(?![A-Za-z0-9_-])`, 'u').test(text) && !owned(file, leafWriter);
    return [
        ...namedFolders(file, text, leaf),
        ...(askedHere
            ? [
                  `${file}: says ${asked}: where the program keeps its files is asked once, by ${leafOwner}, and every path is handed down from it`,
              ]
            : []),
        ...(writesLeaf
            ? [
                  `${file}: writes the leaf \`${leaf}\`: one constant of ${leafWriter} says it, and every path is built from that`,
              ]
            : []),
    ];
}

// invariant: the leaf the files are judged under is the one of the channel the sources run as, `next`, drawn from the
// table of channels, which names every leaf once (`specs/architecture/channels`): no file of the product names it, the
// product's declaration included, and the release's leaf, the product's word, is a folder no brick names either.
export function leafOf(
    names: { readonly next: { readonly leaf: string } },
    program: string,
): readonly string[] {
    const { leaf } = names.next;
    if (!leafName.test(leaf)) {
        return [
            `${table}: the leaf of next is \`${leaf}\`: the one folder name the program keeps its files under is in lowercase letters, digits and dashes`,
        ];
    }
    return leaf === program
        ? [
              `${table}: the leaf of next is \`${leaf}\`, the name of the program, which is the release's: the two channels share no path`,
          ]
        : [];
}

function besides(tree: Tree): readonly string[] {
    const product = parsed(tree.files.read('product.yaml')) ?? {};
    const wrong = leafOf(channels, textOf(product.program));
    if (wrong.length > 0) {
        return wrong;
    }
    const { leaf } = channels.next;
    return productFiles(tree)
        .filter((file) => (tree.zones.get(zoneOf(tree, file))?.kinds.length ?? 0) === 0)
        .flatMap((file) => rooted(tree, file, leaf));
}

// invariant: the program keeps its files under one leaf. The table of channels names it once, it is not the name of
// the program, under which the release keeps its own, and no code names another folder of the roots the system gives;
// the leaf itself is written by the one brick that holds the names of a build. A document of the store
// names the file of a machine's tool it writes, never the program's.
export const beside: Rule = {
    check: besides,
    id: 'K-05',
    name: 'the program keeps its files under one leaf',
    protects:
        'this tree runs beside the release and shares no path with it: the table of channels names one folder name for the sources, which is not the name of the program, one brick writes it, and no code names another folder of the roots the system gives',
};
