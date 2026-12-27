import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

import {
    declarations,
    declaredFile,
} from '../../../packages/core/plugin/specs/schema/provision/__setup__/cases.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { lineOf, nodesOf, productFiles } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';
import { programOf, root } from './__setup__/emit.ts';

const owners = new Map([
    ['Manifest', ''],
    ['App', 'app.'],
    ['InstalledIf', 'app.install.script.installed-if.'],
    ['Setting', 'settings.'],
    ['Service', 'service.'],
    ['Cookies', 'service.cookies.'],
]);

function property(symbol: ts.Symbol): string | undefined {
    for (const declaration of symbol.declarations ?? []) {
        if (
            !ts.isPropertySignature(declaration) ||
            !declaration.getSourceFile().fileName.startsWith(join(root, 'packages/core/plugin/'))
        ) {
            continue;
        }
        const alias = declaration.parent.parent;
        if (ts.isTypeAliasDeclaration(alias)) {
            const prefix = owners.get(alias.name.text);
            if (prefix !== undefined) {
                return `${prefix}${symbol.name} effect`;
            }
        }
    }
    return undefined;
}

const readers = new Set([
    'Object.getOwnPropertyDescriptor',
    'Object.hasOwn',
    'Reflect.get',
    'Reflect.has',
]);

function asked(node: ts.Node): readonly [ts.Node, ts.Node] | undefined {
    if (!ts.isCallExpression(node) || !readers.has(node.expression.getText())) {
        return undefined;
    }
    const [target, key] = node.arguments;
    return target && key ? [target, key] : undefined;
}

function access(node: ts.Node): readonly [ts.Node, ts.Node] | undefined {
    if (ts.isPropertyAccessExpression(node)) {
        return [node.expression, node.name];
    }
    if (ts.isElementAccessExpression(node)) {
        return [node.expression, node.argumentExpression];
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        return [node.parent, node.propertyName ?? node.name];
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InKeyword) {
        return [node.right, node.left];
    }
    return asked(node);
}

function keyOf(checker: ts.TypeChecker, key: ts.Node): string | undefined {
    if (
        ts.isIdentifier(key) &&
        (ts.isPropertyAccessExpression(key.parent) || ts.isBindingElement(key.parent))
    ) {
        return key.text;
    }
    const type = checker.getTypeAtLocation(ts.isComputedPropertyName(key) ? key.expression : key);
    return type.isStringLiteral() ? type.value : undefined;
}

// value: the calls that hand on every key a value holds, whichever it is.
const whole = new Set([
    'JSON.stringify',
    'Object.assign',
    'Object.entries',
    'Object.getOwnPropertyDescriptors',
    'Object.keys',
    'Object.values',
    'Reflect.ownKeys',
    'structuredClone',
]);

function wholes(node: ts.Node): readonly ts.Node[] {
    if (ts.isForInStatement(node)) {
        return [node.expression];
    }
    return ts.isCallExpression(node) && whole.has(node.expression.getText())
        ? [...node.arguments]
        : [];
}

// invariant: a type of its own that names a declared field takes the field out of this guard's sight, so handing it a
// value of the plugin is a read of that field.
function disguised(checker: ts.TypeChecker, node: ts.Node): readonly string[] {
    const taken = ts.isVariableDeclaration(node.parent) && node.parent.type === undefined;
    if (taken || !ts.isExpression(node) || ts.isObjectLiteralExpression(node)) {
        return [];
    }
    const target = ts.isAsExpression(node.parent)
        ? checker.getTypeFromTypeNode(node.parent.type)
        : checker.getContextualType(node);
    if (target === undefined) {
        return [];
    }
    const wanted = checker.getNonNullableType(target);
    return checker
        .getNonNullableType(checker.getTypeAtLocation(node))
        .getProperties()
        .flatMap((symbol) => {
            const claim = property(symbol);
            const known = claim === undefined ? undefined : wanted.getProperty(symbol.name);
            return claim !== undefined && known !== undefined && property(known) === undefined
                ? [claim]
                : [];
        });
}

// value: each read that only validates, by its file, its words and the rule or the function it stands in.
const validations = new Set([
    "packages/core/plugin/contents.ts given.effect 'administrator-needs-an-effect'",
    "packages/core/plugin/manifest.ts given.service 'holds-something'",
    "packages/core/plugin/manifest.ts given.service 'service-provides'",
    'packages/core/machine/plugin/internal/domain/probes.ts sign?.script appSignSaid',
]);

// invariant: a read of the reader's own rules is no consumer, and neither is the refusal of an app's script probe.
function validation(file: string, node: ts.Node): boolean {
    const rule = ts.findAncestor(
        node,
        (one): one is ts.CallExpression =>
            ts.isCallExpression(one) && one.expression.getText() === 'rule',
    );
    const place =
        rule?.arguments[0]?.getText() ??
        ts.findAncestor(node, ts.isFunctionDeclaration)?.name?.text ??
        '';
    return validations.has(`${file} ${node.getText()} ${place}`);
}

type Read = { readonly claim: string; readonly file: string; readonly line: number };

function claimsOf(
    checker: ts.TypeChecker,
    keys: ReadonlySet<string | undefined>,
    node: ts.Node,
): readonly string[] {
    const pair = access(node);
    if (!pair) {
        return wholes(node).flatMap((value) =>
            checker
                .getNonNullableType(checker.getTypeAtLocation(value))
                .getProperties()
                .flatMap((symbol) => property(symbol) ?? []),
        );
    }
    const [target, key] = pair;
    const name = keyOf(checker, key);
    if (name !== undefined && !keys.has(name)) {
        return [];
    }
    return checker
        .getTypeAtLocation(target)
        .getNonNullableType()
        .getProperties()
        .filter((symbol) => name === undefined || symbol.name === name)
        .flatMap((symbol) => property(symbol) ?? []);
}

function consumers(
    program: ts.Program,
    paths: readonly string[],
    declared: ReadonlyMap<string, string>,
): readonly Read[] {
    const checker = program.getTypeChecker();
    const keys = new Set(
        [...declared.keys()].map((claim) => claim.split(' ')[0]?.split('.').at(-1)),
    );
    return paths.flatMap((file) => {
        const source = program.getSourceFile(join(root, file));
        if (!source) {
            throw new Error(`unread production file ${file}`);
        }
        const manifests = /manifest/iu.test(source.text);
        return nodesOf(source).flatMap((node) =>
            [...claimsOf(checker, keys, node), ...(manifests ? disguised(checker, node) : [])]
                .filter((claim) => declared.has(claim) && !validation(file, node))
                .map((claim) => ({ claim, file, line: lineOf(node) })),
        );
    });
}

const sample = 'packages/core/plugin/consumer.ts';
const example = `import type { Manifest, Service, Setting, Cookies, InstalledIf } from './manifest.ts';
export function consume(plugin: Manifest, service: Service, cookies: Cookies, probe: InstalledIf, one: Setting) {
    const { service: needed } = plugin;
    const app = plugin.app;
    const key = 'updates';
    return [needed, app?.[key], service.entry,
        service['cookies'], cookies.domains, cookies.names, probe.script, one.effect];
}
export const unrelated = (item: { service: string }) => item.service;
`;

const aside = 'packages/core/plugin/aside.ts';
const hidden = `import type { Manifest, Setting } from './manifest.ts';
type Mine = { readonly service?: object };
export function asked(manifest: Manifest) {
    const mine: Mine = manifest;
    return mine.service;
}
export const listed = (one: Setting) => Object.entries(one).filter(([key]) => key === 'effect');
export const told = (manifest: Manifest) => JSON.stringify(manifest.service);
`;

type Tree = { readonly files: readonly string[]; readonly program: ts.Program };

const built: { tree?: Tree } = {};

// value: every production file and both samples in one program, built once for the proofs of this file.
function production(): Tree {
    if (built.tree === undefined) {
        const files = productFiles(load(filesOnDisk(root)));
        const program = programOf([...files, aside, sample], {
            [aside]: hidden,
            [sample]: example,
        });
        built.tree = { files, program };
    }
    return built.tree;
}

describe('consumers', () => {
    test('a field read through every key of a value, or through a type of its own, is still a read', () => {
        // Given - a manifest held as another type, and two values handed on whole
        const declared = declarations(readFileSync(join(root, declaredFile), 'utf8'));
        const found = consumers(production().program, [aside], declared);

        // Then - each line that takes the field out of sight is named
        expect(found.map(({ claim, line }) => `${String(line)} ${claim}`).toSorted()).toStrictEqual(
            [
                '4 service effect',
                '7 settings.effect effect',
                '8 service effect',
                '8 service.cookies effect',
                '8 service.entry effect',
            ],
        );
    });

    test('a new production read needs an effect case before its declaration can stand', () => {
        // Given - all production files and a reader outside the install and update paths
        const { files, program } = production();
        const declared = declarations(readFileSync(join(root, declaredFile), 'utf8'));
        const found = consumers(program, [...files, sample], declared);

        // Then - every declared field is caught on the sample and only validation reads it in production
        expect(
            found
                .filter(({ file }) => file === sample)
                .map(({ claim }) => claim)
                .toSorted(),
        ).toStrictEqual([...declared.keys()].toSorted());
        expect(found.filter(({ file }) => file !== sample)).toStrictEqual([]);
    });
});
