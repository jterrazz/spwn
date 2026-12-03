import ts from 'typescript';

import { listOf, parsed, textOf } from '../fields.ts';
import { extensions, kernel, zoneOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { standing } from './oldprogram.ts';

// value: the one file that reads the environment, the engine's process adapter, and the one variable it reads.
export const environmentAdapter =
    'core/engine/engine/internal/infrastructure/process/environment.ts';
const home = 'HOME';

// value: the globals the environment hangs from, and the two names of the module of the process.
const holders = ['Bun', 'process'];
const processModules = new Set(['node:process', 'process']);

function fromProcess(statement: ts.Statement): statement is ts.ImportDeclaration {
    return (
        ts.isImportDeclaration(statement) &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        processModules.has(statement.moduleSpecifier.text)
    );
}

// value: every name the file holds the process by: the two globals, and the module of the process imported whole or
// by its namespace, under any name.
function holdersOf(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set(holders);
    for (const statement of source.statements.filter(fromProcess)) {
        const clause = statement.importClause;
        if (clause?.name !== undefined) {
            names.add(clause.name.text);
        }
        if (clause?.namedBindings !== undefined && ts.isNamespaceImport(clause.namedBindings)) {
            names.add(clause.namedBindings.name.text);
        }
    }
    return names;
}

// value: an import of the module of the process that takes `env` out of it by its name, under any name.
function importsEnv(node: ts.Node): boolean {
    if (!ts.isImportDeclaration(node) || !fromProcess(node)) {
        return false;
    }
    const bound = node.importClause?.namedBindings;
    return (
        bound !== undefined &&
        ts.isNamedImports(bound) &&
        bound.elements.some((element) => (element.propertyName ?? element.name).text === 'env')
    );
}

function holder(node: ts.Expression, names: ReadonlySet<string>): boolean {
    const at = unwrapped(node);
    if (ts.isIdentifier(at)) {
        return names.has(at.text);
    }
    if (ts.isPropertyAccessExpression(at)) {
        return (
            holders.includes(at.name.text) &&
            ts.isIdentifier(at.expression) &&
            at.expression.text === 'globalThis'
        );
    }
    return (
        ts.isMetaProperty(at) &&
        at.keywordToken === ts.SyntaxKind.ImportKeyword &&
        at.name.text === 'meta'
    );
}

function namedEnv(name: ts.Node): boolean {
    return (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text === 'env';
}

// value: the node that reads the environment, as a reader would point at it: `process.env`, `Bun.env`,
// `import.meta.env`, a key of the process named `env`, `env` taken out of the process by its name, or imported by it
// from the module of the process.
function envKeyed(node: ts.Node, names: ReadonlySet<string>): boolean {
    return (
        (ts.isPropertyAccessExpression(node) &&
            namedEnv(node.name) &&
            holder(node.expression, names)) ||
        (ts.isElementAccessExpression(node) &&
            namedEnv(node.argumentExpression) &&
            holder(node.expression, names))
    );
}

function reading(node: ts.Node, names: ReadonlySet<string>): ts.Node | undefined {
    if (importsEnv(node) || envKeyed(node, names)) {
        return node;
    }
    if (
        ts.isVariableDeclaration(node) &&
        node.initializer !== undefined &&
        ts.isObjectBindingPattern(node.name) &&
        holder(node.initializer, names) &&
        node.name.elements.some((element) => namedEnv(element.propertyName ?? element.name))
    ) {
        return node;
    }
    return undefined;
}

// value: the words a reading is said by: the variable read after it, when it is read by its name.
function said(node: ts.Node): ts.Node {
    const { parent } = node;
    return (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
        (ts.isElementAccessExpression(parent) && parent.expression === node)
        ? parent
        : node;
}

function homeRead(node: ts.Node): boolean {
    const whole = said(node);
    return whole !== node && ts.isPropertyAccessExpression(whole) && whole.name.text === home;
}

function readings(tree: Tree, file: string): readonly string[] {
    const source = sourceOf(tree, file);
    const names = holdersOf(source);
    return nodesOf(source).flatMap((node) => {
        const read = reading(node, names);
        if (read === undefined || (file === environmentAdapter && homeRead(read))) {
            return [];
        }
        return [
            `${file}: line ${String(lineOf(read))} reads the environment, ${said(read).getText()}: only ${environmentAdapter} reads it, and the home alone; a unit declares its section of the configuration and is handed its values`,
        ];
    });
}

// invariant: how the program runs is read once, in one place: the engine's process adapter reads the home and no
// other variable, and no file of the product reads the environment by any of its names, the process's, Bun's or the
// bundle's, the module of the process imported whole, by its namespace or for `env` alone, under any name; a proof hands a program the variables it runs with, so it is not judged.
export const environment: Rule = {
    check: (tree) => productFiles(tree).flatMap((file) => readings(tree, file)),
    id: 'K-01',
    name: 'only the adapter of the configuration reads the environment',
    protects:
        'how the program runs is read once, in one place, and each unit is handed its own section: no unit reads a variable of its own',
};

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
const leafName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

function owned(file: string, owner: string): boolean {
    return file.startsWith(`${owner}/`);
}

function namedFolders(file: string, text: string, leaf: string): readonly string[] {
    return [...text.matchAll(rootedPath)]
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
        new RegExp(`['"\`]${leaf}(?![A-Za-z0-9_-])`, 'u').test(text) && !owned(file, leafOwner);
    return [
        ...namedFolders(file, text, leaf),
        ...(askedHere
            ? [
                  `${file}: says ${asked}: where the program keeps its files is asked once, by ${leafOwner}, and every path is handed down from it`,
              ]
            : []),
        ...(writesLeaf
            ? [
                  `${file}: writes the leaf \`${leaf}\`: one constant of ${leafOwner} says it, and every path is built from that`,
              ]
            : []),
    ];
}

function besides(tree: Tree): readonly string[] {
    const product = parsed(tree.files.read('product.yaml')) ?? {};
    const leaf = textOf(product.leaf);
    if (!leafName.test(leaf)) {
        return [
            'product.yaml: names no leaf: the one folder name the program keeps its files under, in lowercase letters, digits and dashes',
        ];
    }
    if (leaf === textOf(product.program)) {
        return [
            `product.yaml: the leaf is \`${leaf}\`, the name of the program: the release this tree replaces keeps its files under that name, and the two share no path`,
        ];
    }
    return productFiles(tree)
        .filter(
            (file) =>
                (tree.zones.get(zoneOf(tree, file))?.kinds.length ?? 0) === 0 &&
                !standing.includes(file),
        )
        .flatMap((file) => rooted(tree, file, leaf));
}

// invariant: the program keeps its files under one leaf. The product names it once, it is not the name of the
// program, under which the release it replaces keeps its own, and no code names another folder of the roots the
// system gives; the leaf itself is written by the one brick that reads how the program runs. The residue of the cut
// names the old program's folder to refuse to open beside it, and a document of the store names the file of a
// machine's tool it writes, never the program's.
export const beside: Rule = {
    check: besides,
    id: 'K-05',
    name: 'the program keeps its files under one leaf',
    protects:
        'this tree runs beside the release it replaces and shares no path with it: the product names one folder name, which is not the name of the program, one brick writes it, and no code names another folder of the roots the system gives',
};
