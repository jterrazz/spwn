import ts from 'typescript';

import { shadowed, unwrapped } from '../syntax.ts';

// value: the two names of the module that makes a require by hand, and the two names of a loader as a key.
const moduleModules = new Set(['module', 'node:module']);
const loaderNames = new Set(['createRequire', 'require']);

// value: an expression with its brackets and the left of a list of expressions taken off: `(0, require)` is `require`.
function bare(node: ts.Expression): ts.Expression {
    let at = unwrapped(node);
    while (ts.isBinaryExpression(at) && at.operatorToken.kind === ts.SyntaxKind.CommaToken) {
        at = unwrapped(at.right);
    }
    return at;
}

function makerImport(statement: ts.Statement): readonly ts.ImportSpecifier[] {
    if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        !moduleModules.has(statement.moduleSpecifier.text)
    ) {
        return [];
    }
    const bound = statement.importClause?.namedBindings;
    return bound !== undefined && ts.isNamedImports(bound) ? bound.elements : [];
}

// value: the names a file holds `createRequire` by, under any name.
export function makersOf(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set(['createRequire']);
    for (const element of source.statements.flatMap(makerImport)) {
        if ((element.propertyName ?? element.name).text === 'createRequire') {
            names.add(element.name.text);
        }
    }
    return names;
}

// value: a name of a loader: `require`, `createRequire` under any name it is imported by, or a key of either name,
// written after a dot or in brackets.
function loaderNamed(
    node: ts.Expression,
    makers: ReadonlySet<string>,
): 'load' | 'make' | undefined {
    const at = bare(node);
    const known = ts.isIdentifier(at) ? makers : loaderNames;
    const text = ts.isIdentifier(at)
        ? at.text
        : ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)
          ? keyOf(at)
          : undefined;
    if (text === 'require') {
        return 'load';
    }
    return text !== undefined && known.has(text) ? 'make' : undefined;
}

// value: whether a call loads a module in place: `import()`, a require by any of its names, or the require a call of
// `createRequire` makes.
export function loads(node: ts.CallExpression, makers: ReadonlySet<string>): boolean {
    const callee = bare(node.expression);
    return (
        callee.kind === ts.SyntaxKind.ImportKeyword ||
        loaderNamed(callee, makers) === 'load' ||
        (ts.isCallExpression(callee) && loaderNamed(callee.expression, makers) === 'make')
    );
}

// value: whether an expression is called where it stands, through brackets and lists of expressions.
function calledHere(node: ts.Expression): boolean {
    let at: ts.Node = node;
    while (
        ts.isParenthesizedExpression(at.parent) ||
        (ts.isBinaryExpression(at.parent) &&
            at.parent.operatorToken.kind === ts.SyntaxKind.CommaToken &&
            at.parent.right === at)
    ) {
        at = at.parent;
    }
    return ts.isCallExpression(at.parent) && at.parent.expression === at;
}

type Named = ts.Node & { readonly name?: ts.Node; readonly propertyName?: ts.Node };

// value: the nodes a name may stand in as the name of a declaration or of a key, never as a value.
const declaring: readonly ((node: ts.Node) => boolean)[] = [
    ts.isBindingElement,
    ts.isClassDeclaration,
    ts.isEnumMember,
    ts.isExportSpecifier,
    ts.isFunctionDeclaration,
    ts.isImportClause,
    ts.isImportEqualsDeclaration,
    ts.isImportSpecifier,
    ts.isMethodDeclaration,
    ts.isMethodSignature,
    ts.isNamespaceImport,
    ts.isParameter,
    ts.isPropertyAccessExpression,
    ts.isPropertyAssignment,
    ts.isPropertyDeclaration,
    ts.isPropertySignature,
    ts.isVariableDeclaration,
];

function inType(node: ts.Node): boolean {
    for (let up: ts.Node = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isTypeNode(up) && !ts.isExpressionWithTypeArguments(up)) {
            return true;
        }
    }
    return false;
}

// value: whether a node says a value where it stands, not the name of a declaration, of a key or of a type.
export function valueUse(node: ts.Node): boolean {
    const parent: Named = node.parent;
    const named =
        declaring.some((is) => is(parent)) &&
        (parent.name === node || parent.propertyName === node);
    return !named && !ts.isQualifiedName(parent) && !inType(node);
}

// value: the key a member is reached by, when it is written: `a.key`, `a['key']`; none for `a[name]`.
export function keyOf(
    node: ts.ElementAccessExpression | ts.PropertyAccessExpression,
): string | undefined {
    if (ts.isPropertyAccessExpression(node)) {
        return node.name.text;
    }
    return ts.isStringLiteralLike(node.argumentExpression)
        ? node.argumentExpression.text
        : undefined;
}

function writtenKeys(name: ts.BindingName): boolean {
    return (
        ts.isObjectBindingPattern(name) &&
        name.elements.every(
            (element) =>
                element.dotDotDotToken === undefined &&
                (element.propertyName === undefined ||
                    ts.isIdentifier(element.propertyName) ||
                    ts.isStringLiteralLike(element.propertyName)),
        )
    );
}

// value: whether an expression is only reached into where it stands, by a key it writes, or taken apart by keys it
// writes: anything else hands it on, or reads a key no one can name.
export function reachedInto(node: ts.Expression): boolean {
    let at: ts.Node = node;
    while (ts.isParenthesizedExpression(at.parent) || ts.isNonNullExpression(at.parent)) {
        at = at.parent;
    }
    const { parent } = at;
    if (
        (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) &&
        parent.expression === at
    ) {
        return keyOf(parent) !== undefined;
    }
    return (
        ts.isTypeOfExpression(parent) ||
        (ts.isVariableDeclaration(parent) && parent.initializer === at && writtenKeys(parent.name))
    );
}

// value: a load in place of one of the modules given, or of a module the file does not name by its words; a loader
// held rather than called, and a require made by hand and held, since what they will load is never known.
export function loadsAny(
    node: ts.Node,
    makers: ReadonlySet<string>,
    modules: ReadonlySet<string>,
): boolean {
    if (ts.isCallExpression(node) && loads(node, makers)) {
        const [module] = node.arguments;
        return module === undefined || !ts.isStringLiteralLike(module) || modules.has(module.text);
    }
    if (ts.isCallExpression(node)) {
        return loaderNamed(node.expression, makers) === 'make' && !calledHere(node);
    }
    return loaderHeld(node, makers);
}

function loaderHeld(node: ts.Node, makers: ReadonlySet<string>): boolean {
    if (ts.isIdentifier(node) && shadowed(node)) {
        return false;
    }
    return (
        (ts.isIdentifier(node) ||
            ts.isPropertyAccessExpression(node) ||
            ts.isElementAccessExpression(node)) &&
        valueUse(node) &&
        loaderNamed(node, makers) !== undefined &&
        !calledHere(node)
    );
}
