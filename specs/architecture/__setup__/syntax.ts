import { builtinModules } from 'node:module';
import ts from 'typescript';

import { literal } from './member.ts';
import { proof, zoneScripts } from './place.ts';
import type { Tree } from './tree.ts';

const parsed = new WeakMap<Tree, Map<string, ts.SourceFile>>();

// value: the syntax of a file, read once per tree.
export function sourceOf(tree: Tree, file: string): ts.SourceFile {
    const known = parsed.get(tree) ?? new Map<string, ts.SourceFile>();
    parsed.set(tree, known);
    const kept = known.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const source = ts.createSourceFile(
        file,
        tree.files.read(file) ?? '',
        ts.ScriptTarget.Latest,
        true,
        file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    known.set(file, source);
    return source;
}

// value: a module of the runtime's own: `node:`, `bun:`, `bun`, or a module of node with no prefix.
export function systemModule(module: string): boolean {
    return /^(?:node|bun):/u.test(module) || module === 'bun' || builtinModules.includes(module);
}

// value: every file of the product: the zones' TypeScript that is no proof and no declaration of types alone.
export function productFiles(tree: Tree): readonly string[] {
    return zoneScripts(tree).filter((file) => !proof(tree, file) && !file.endsWith('.d.ts'));
}

// value: every node of a file, each before its children.
export function nodesOf(source: ts.SourceFile): readonly ts.Node[] {
    const found: ts.Node[] = [];
    const visit = (node: ts.Node): void => {
        found.push(node);
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(source, visit);
    return found;
}

export function lineOf(node: ts.Node): number {
    const source = node.getSourceFile();
    return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

// value: whether a node runs as its module loads: no function holds it.
export function loading(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isFunctionLike(up) || ts.isClassStaticBlockDeclaration(up)) {
            return false;
        }
    }
    return true;
}

export function unwrapped(node: ts.Expression): ts.Expression {
    let at = node;
    while (ts.isParenthesizedExpression(at)) {
        at = at.expression;
    }
    return at;
}

// value: the module a call loads in place, `require('x')` or `import('x')`, awaited, in brackets or not.
export function loadedIn(node: ts.Expression): string | undefined {
    let at = unwrapped(node);
    while (ts.isAwaitExpression(at)) {
        at = unwrapped(at.expression);
    }
    if (!ts.isCallExpression(at)) {
        return undefined;
    }
    const [module] = at.arguments;
    const loads =
        at.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(at.expression) && at.expression.text === 'require');
    return loads && module !== undefined && ts.isStringLiteralLike(module)
        ? module.text
        : undefined;
}

// value: the name an expression is reached through: `a` of `a.b[c].d`, of `(a)` and of `a!`.
export function rootOf(node: ts.Expression): ts.Identifier | undefined {
    let at: ts.Expression = node;
    while (
        ts.isPropertyAccessExpression(at) ||
        ts.isElementAccessExpression(at) ||
        ts.isParenthesizedExpression(at) ||
        ts.isNonNullExpression(at)
    ) {
        at = at.expression;
    }
    return ts.isIdentifier(at) ? at : undefined;
}

function binds(name: ts.BindingName, text: string): boolean {
    if (ts.isIdentifier(name)) {
        return name.text === text;
    }
    return name.elements.some(
        (element) => !ts.isOmittedExpression(element) && binds(element.name, text),
    );
}

function statementBinds(statement: ts.Statement, text: string): boolean {
    if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.some((each) => binds(each.name, text));
    }
    return (
        (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
        statement.name?.text === text
    );
}

function listBinds(list: ts.ForInitializer | undefined, text: string): boolean {
    return (
        list !== undefined &&
        ts.isVariableDeclarationList(list) &&
        list.declarations.some((each) => binds(each.name, text))
    );
}

export function declares(scope: ts.Node, text: string): boolean {
    if (ts.isFunctionLike(scope)) {
        return scope.parameters.some((parameter) => binds(parameter.name, text));
    }
    if (ts.isCatchClause(scope)) {
        return (
            scope.variableDeclaration !== undefined && binds(scope.variableDeclaration.name, text)
        );
    }
    if (ts.isForStatement(scope) || ts.isForOfStatement(scope) || ts.isForInStatement(scope)) {
        return listBinds(scope.initializer, text);
    }
    if (ts.isBlock(scope) || ts.isCaseClause(scope) || ts.isDefaultClause(scope)) {
        return scope.statements.some((statement) => statementBinds(statement, text));
    }
    return false;
}

// value: whether a name is declared again between where it is said and the module's level, so that it is not the
// module's binding.
export function shadowed(name: ts.Identifier): boolean {
    for (let up = name.parent; !ts.isSourceFile(up); up = up.parent) {
        if (declares(up, name.text)) {
            return true;
        }
    }
    return false;
}

function namesOf(clause: ts.ImportClause): readonly string[] {
    const bound = clause.namedBindings;
    const named =
        bound !== undefined && ts.isNamedImports(bound)
            ? bound.elements.filter((each) => !each.isTypeOnly).map((each) => each.name.text)
            : [];
    return [
        ...(clause.name === undefined ? [] : [clause.name.text]),
        ...(bound !== undefined && ts.isNamespaceImport(bound) ? [bound.name.text] : []),
        ...named,
    ];
}

// value: each name a file imports a value by, with the module it comes from.
export function importsOf(source: ts.SourceFile): ReadonlyMap<string, string> {
    return new Map(
        source.statements.filter(ts.isImportDeclaration).flatMap((statement) => {
            const clause = statement.importClause;
            const module = literal(statement.moduleSpecifier) ?? '';
            return clause === undefined || clause.phaseModifier === ts.SyntaxKind.TypeKeyword
                ? []
                : namesOf(clause).map((name) => [name, module] as const);
        }),
    );
}
