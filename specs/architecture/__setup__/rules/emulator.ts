import { posix } from 'node:path';
import ts from 'typescript';

import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    isScript,
    marker,
    proof,
    walk,
    walkEmulator,
    withinEmulator,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the name the emulator is imported by, the name of its member.
export const emulatorName = '@spwn/test/double';
// value: every name the package exposes of the emulator: its API, its cases, its data, its shim, its mounts, and the reader
// that holds a fixture to the commit of git it was copied from.
const emulatorFaces = new Set([
    emulatorName,
    '@spwn/test/cases',
    '@spwn/test/copied',
    '@spwn/test/data',
    '@spwn/test/kernel',
    '@spwn/test/guard',
    '@spwn/test/mounted',
    '@spwn/test/run',
    '@spwn/test/bin',
    '@spwn/test/specification',
    '@spwn/test/systems',
]);
export function emulatorModule(module: string): boolean {
    return emulatorFaces.has(module) || module.startsWith(`${emulatorName}/`);
}

// value: every TypeScript file outside the emulator: the zones', and the proofs of the root.
function outside(tree: Tree): readonly string[] {
    return [...zoneScripts(tree), ...walk(tree, marker, isScript)];
}

function named(edge: Edge): boolean {
    return emulatorModule(edge.specifier);
}

// value: an edge that lands in the emulator, by its name or by a path to one of its files.
function reaches(edge: Edge): boolean {
    return (
        (edge.target.kind === 'local' && withinEmulator(edge.target.path)) ||
        (edge.target.kind === 'unexported' && named(edge))
    );
}

// invariant: the emulator is a proof's: no product file imports it, whether a shipped entry reaches that file today or
// not, so no program can be composed with an emulated system (PLAN-TS amendment 19).
export const proved: Rule = {
    check(tree) {
        return outside(tree)
            .filter((file) => !proof(tree, file))
            .flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter(reaches)
                    .map(
                        (edge) =>
                            `${file}: imports ${edge.specifier}: the emulator is a proof's, and a product file never imports it`,
                    ),
            );
    },
    id: 'I-19',
    name: "the emulator is a proof's",
    protects:
        'a shipped program is composed with the real system alone: the emulated one is imported by proofs, never by a file of the product',
};

// invariant: outside its member the emulator is reached by the names it exports alone, never by a path into its
// source, so what an extension builds on is its public API and nothing the package may change under it.
export const throughItsApi: Rule = {
    check(tree) {
        return outside(tree).flatMap((file) =>
            factsOf(tree, file)
                .edges.filter(
                    (edge) => reaches(edge) && (!named(edge) || edge.target.kind !== 'local'),
                )
                .map(
                    (edge) =>
                        `${file}: imports ${edge.specifier}: the emulator is reached through its public API, ${emulatorName}`,
                ),
        );
    },
    id: 'I-20',
    name: 'the emulator is reached through its public API',
    protects:
        "an extension's programs and slices are written against the package's primitives alone, so the package can change its machine without breaking one",
};

// value: the one file that reads the package's data into a folder, beside the data it reads, which the Go oracle reads
// too through a copy.
export const dataLoader = 'packages/test/case/own.ts';
// value: where the package reads its data (`packages/test/double/src/data.ts`), the two functions that make the package's data and
// the files that may name each: the loader reads the folder at a path, and the package's own tests of its strictness
// write one in memory. A machine takes a folder the package made alone, so no other file makes the package's data.
const reader = 'packages/test/double/src/data.ts';
const confined: ReadonlyMap<string, (file: string) => boolean> = new Map([
    ['readPackageData', (file) => file === dataLoader || file === reader],
    [
        'memoryPackageData',
        (file) => file.startsWith('packages/test/specs/emulator/') || file === reader,
    ],
]);
const dataSteps = ['packages', 'test', 'systems'] as const;
const dataFolder = dataSteps.join('/');

function isText(node: ts.Node): node is ts.NoSubstitutionTemplateLiteral | ts.StringLiteral {
    return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
}

function loaded(expression: ts.Expression, names: ReadonlySet<string>): boolean {
    let at = expression;
    while (
        ts.isPropertyAccessExpression(at) ||
        ts.isElementAccessExpression(at) ||
        ts.isParenthesizedExpression(at) ||
        ts.isNonNullExpression(at)
    ) {
        at = at.expression;
    }
    if (ts.isCallExpression(at)) {
        return ts.isIdentifier(at.expression) && at.expression.text === 'packageData';
    }
    return ts.isIdentifier(at) && names.has(at.text);
}

function bound(name: ts.BindingName): readonly string[] {
    if (ts.isIdentifier(name)) {
        return [name.text];
    }
    return name.elements.flatMap((element) =>
        ts.isOmittedExpression(element) ? [] : bound(element.name),
    );
}

// value: the names a file binds to what the loader handed it: the package's data, or a part of it.
function handed(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set<string>();
    for (const node of nodesOf(source)) {
        if (
            ts.isVariableDeclaration(node) &&
            node.initializer !== undefined &&
            loaded(node.initializer, names)
        ) {
            for (const name of bound(node.name)) {
                names.add(name);
            }
        }
    }
    return names;
}

// value: the folder a file stands in, as `import.meta.dir`, `import.meta.dirname` or `__dirname` says it.
function here(node: ts.Node): boolean {
    return (
        (ts.isPropertyAccessExpression(node) &&
            ts.isMetaProperty(node.expression) &&
            (node.name.text === 'dir' || node.name.text === 'dirname')) ||
        (ts.isIdentifier(node) && node.text === '__dirname')
    );
}

// invariant: a path built from the file's own folder and texts alone is resolved against that folder, so `..` steps
// that land on the package's data are caught as the literal path is.
function landed(call: ts.CallExpression, file: string): boolean {
    const [first, ...rest] = call.arguments;
    if (first === undefined || !here(first)) {
        return false;
    }
    const steps = [];
    for (const argument of rest) {
        if (!isText(argument)) {
            break;
        }
        steps.push(argument.text);
    }
    const reached = posix.join(posix.dirname(file), ...steps);
    return reached === dataFolder || reached.startsWith(`${dataFolder}/`);
}

function joined(call: ts.CallExpression, file: string): boolean {
    const texts = call.arguments.map((argument) => (isText(argument) ? argument.text : undefined));
    return (
        texts.some((_, index) => dataSteps.every((step, at) => texts[index + at] === step)) ||
        landed(call, file)
    );
}

// value: the name a node says, as an identifier or a text.
function said(node: ts.Node): string | undefined {
    return ts.isIdentifier(node) || isText(node) ? node.text : undefined;
}

// value: the function that makes the package's data a node names where its file may not name it.
function lawless(file: string, node: ts.Node): string | undefined {
    const name = said(node);
    return name !== undefined && confined.get(name)?.(file) === false ? name : undefined;
}

function builds(file: string, source: ts.SourceFile): readonly string[] {
    const names = handed(source);
    return nodesOf(source).flatMap((node) => {
        const at = (): string => `${file}: line ${String(lineOf(node))}`;
        if (isText(node) && node.text === dataFolder) {
            return [`${at()} names ${dataFolder}: ${one}`];
        }
        if (ts.isCallExpression(node) && joined(node, file)) {
            return [`${at()} joins ${dataFolder}: ${one}`];
        }
        const naming = lawless(file, node);
        if (naming !== undefined) {
            return [`${at()} names ${naming}: ${one}`];
        }
        if (
            (ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) &&
            loaded(node.expression, names)
        ) {
            return [`${at()} spreads the package's data: ${one}`];
        }
        return [];
    });
}

const one =
    'the package data has one loader, packages/test/case/own.ts, which a proof imports as @spwn/test/data: a folder built from it by hand can attest or declare what no real run did';

// invariant: the package's data, the cases, rows and ledgers of `packages/test/systems/`, is read into a folder by one loader
// alone: no other file of a proof or of the emulator names that folder, joins its path, or copies what the loader
// handed it into a folder of its own. An extension reads its own folder with its own loader, and a folder a proof
// writes in memory names none of the package's. This is the second line: the first is the runtime's, which a machine
// takes only a folder the package read from a path (`readPackageData`) or, in its own strictness tests, wrote in
// memory (`memoryPackageData`), and no name of either is said but in the places that may, by an import, an alias, a
// namespace's property or a call. The rules' own folder is the judge, and said none. What no syntax holds: a path built
// from parts that are not texts, and data copied through a function.
export const loadedOnce: Rule = {
    check(tree) {
        return [...new Set([...outside(tree), ...walkEmulator(tree, isScript)])]
            .filter((file) => file !== dataLoader && !file.startsWith('specs/architecture/'))
            .flatMap((file) => builds(file, sourceOf(tree, file)));
    },
    id: 'I-28',
    name: "the package's data has one loader",
    protects:
        'a machine is held to what real runs attested of the package: no proof can hand it data it wrote itself, a row or a stand-in no real run gave',
};

// invariant: the emulator imports nothing of a zone: no extension and nothing of the product. An extension extends it
// by handing it programs, never by being named in it.
export const standsAlone: Rule = {
    check(tree) {
        return walkEmulator(tree, isScript).flatMap((file) =>
            factsOf(tree, file)
                .edges.filter(
                    (edge) => edge.target.kind === 'local' && zoneOf(tree, edge.target.path) !== '',
                )
                .map(
                    (edge) =>
                        `${file}: imports ${edge.specifier}: the emulator imports no extension and nothing of the product`,
                ),
        );
    },
    id: 'I-21',
    name: 'the emulator imports no extension',
    protects:
        'the package is the same for every extension: an extension declares its programs in its own folder and hands them to a machine, and the package never names one',
};
