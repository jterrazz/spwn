import ts from 'typescript';

import { isScript, walk, within } from '../place.ts';
import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { outside } from './sandbox.ts';

// value: the three faces a suite declares its services and its specification by, and the files they stand for, which
// the package's own specifications name by their path.
const faces: ReadonlyMap<string, string> = new Map([
    ['@spwn/test/cell', 'packages/test/cell/src/service.ts'],
    ['@spwn/test/specification', 'packages/test/specification/specification.ts'],
    ['@spwn/test/systems', 'packages/test/double/src/services.ts'],
]);
const servicesFaces = new Set(['@spwn/test/cell', '@spwn/test/systems']);
// value: the parts of the package, whose own sources reach each other by path and declare no suite.
const parts = [
    'packages/test/case',
    'packages/test/cell',
    'packages/test/double',
    'packages/test/route',
    'packages/test/specification',
];
const specificationSuffix = '.specification.ts';
const testFile = /\.(?:spec|test)\.tsx?$/u;

// value: every TypeScript file a suite may stand in: the zones', the proofs of the root and the package's specs, never
// the rules' own folder nor a part of the package.
function judgedFiles(tree: Tree): readonly string[] {
    return [...new Set([...outside(tree), ...walk(tree, 'packages/test/specs', isScript)])].filter(
        (file) =>
            !file.startsWith('specs/architecture/') && !parts.some((part) => within(file, part)),
    );
}

// value: the face an import names, by its name or by the path of its file; empty for any other.
function faceOf(tree: Tree, file: string, module: string): string {
    if (faces.has(module)) {
        return module;
    }
    const target = resolved(tree, file, module);
    if (target.kind !== 'local') {
        return '';
    }
    return [...faces].find(([, path]) => path === target.path)?.[0] ?? '';
}

interface Imported {
    readonly module: string;
    readonly names: readonly ts.Identifier[];
    readonly node: ts.ImportDeclaration;
}

function importsIn(source: ts.SourceFile): readonly Imported[] {
    return source.statements.filter(ts.isImportDeclaration).map((node) => {
        const module = ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : '';
        const bindings = node.importClause?.namedBindings;
        const names =
            bindings !== undefined && ts.isNamedImports(bindings)
                ? bindings.elements.map((element) => element.name)
                : [];
        return { module, names, node };
    });
}

// value: whether a node stands as the value of a property of the object handed as `services`.
function declaredService(node: ts.Node): boolean {
    let at: ts.Node = node;
    while (ts.isCallExpression(at.parent) || ts.isPropertyAccessExpression(at.parent)) {
        at = at.parent;
    }
    const property = at.parent;
    if (!ts.isPropertyAssignment(property) || property.initializer !== at) {
        return false;
    }
    const record = property.parent;
    const holder = record.parent;
    return (
        ts.isPropertyAssignment(holder) &&
        ts.isIdentifier(holder.name) &&
        holder.name.text === 'services'
    );
}

// value: the names a face is imported under that are not its own: `import { cell as box }` and `import * as faces`, which
// the rules that read a suite's tier from its specification's text would miss.
function renamedFaces(tree: Tree, file: string, source: ts.SourceFile): readonly string[] {
    return source.statements.filter(ts.isImportDeclaration).flatMap((node) => {
        const module = ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : '';
        const bindings = node.importClause?.namedBindings;
        if (faceOf(tree, file, module) === '' || bindings === undefined) {
            return [];
        }
        if (ts.isNamespaceImport(bindings)) {
            return [
                `${file}: line ${String(lineOf(node))} imports * as ${bindings.name.text} from ${module}: a face is imported under its own names, so a suite's tier reads from its text`,
            ];
        }
        return bindings.elements
            .filter((element) => element.propertyName !== undefined)
            .map(
                (element) =>
                    `${file}: line ${String(lineOf(element))} imports ${element.propertyName?.getText() ?? ''} as ${element.name.text}: a face is imported under its own names, so a suite's tier reads from its text`,
            );
    });
}

function specificationSaid(tree: Tree, file: string, source: ts.SourceFile): readonly string[] {
    const imported = importsIn(source).flatMap(({ module, names }) =>
        servicesFaces.has(faceOf(tree, file, module)) ? names.map((name) => name.text) : [],
    );
    const services = new Set(imported);
    const used = nodesOf(source).filter(
        (node): node is ts.Identifier =>
            ts.isIdentifier(node) &&
            services.has(node.text) &&
            !ts.isImportSpecifier(node.parent) &&
            Reflect.get(node.parent, 'name') !== node,
    );
    const loose = used
        .filter((node) => !declaredService(node))
        .map(
            (node) =>
                `${file}: line ${String(lineOf(node))} uses the service ${node.text} outside the services record: each service is a value of the record the specification declares`,
        );
    const called = new Set(used.filter(declaredService).map((node) => node.text));
    const both =
        called.has('cell') && called.has('contract')
            ? [
                  `${file}: declares a cell() and a contract(): no host holds both, so each is declared in a specification of its own`,
              ]
            : [];
    return [...renamedFaces(tree, file, source), ...loose, ...both];
}

function testSaid(tree: Tree, file: string, source: ts.SourceFile): readonly string[] {
    const imports = importsIn(source);
    const specifications = imports.filter(({ module }) => module.endsWith(specificationSuffix));
    const packaged = imports
        .filter(({ module }) => module === '@spwn/test' || module.startsWith('@spwn/test/'))
        .filter(() => specifications.length > 0)
        .map(
            ({ module, node }) =>
                `${file}: line ${String(lineOf(node))} imports ${module} beside its specification: a test file takes all it uses of the package through its one specification`,
        );
    const more =
        specifications.length > 1
            ? [
                  `${file}: imports ${String(specifications.length)} specifications: a test file imports one`,
              ]
            : [];
    return [...more, ...packaged];
}

// invariant: rule 7 of TEST-PACKAGE: only a `*.specification.ts` imports `@spwn/test/specification`,
// `@spwn/test/cell` or `@spwn/test/systems` (by name, or the package's own specifications by the path of their file);
// each service a specification imports is a value of its `services` record; a test file that imports a specification
// imports one, and nothing of `@spwn/test`; and a specification declares a cell() or a contract(), never both. The
// router reads a suite's tier from its one specification's services, so each of these keeps that read true.
export const declaredInSpecifications: Rule = {
    check(tree) {
        return judgedFiles(tree).flatMap((file) => {
            const source = sourceOf(tree, file);
            if (file.endsWith(specificationSuffix)) {
                return specificationSaid(tree, file, source);
            }
            const faced = importsIn(source)
                .filter(({ module }) => faceOf(tree, file, module) !== '')
                .map(
                    ({ module, node }) =>
                        `${file}: line ${String(lineOf(node))} imports ${module}: only a *.specification.ts declares a specification and its services`,
                );
            return [...faced, ...(testFile.test(file) ? testSaid(tree, file, source) : [])];
        });
    },
    id: 'I-37',
    name: 'a suite declares its services in its one specification',
    protects:
        'the router sends a suite to the tier its specification declares, so a service reached any other way, or a suite of two specifications, would run where its services cannot hold',
};
