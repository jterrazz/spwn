import ts from 'typescript';

// value: what a name stands for where it is said: a class, a function, an import, an element of what a loop
// iterates, a parameter, an exported expression, a variable, or a binding whose value no rule follows (a caught
// error, an enum).
export type Binding =
    | { readonly kind: 'class'; readonly node: ts.ClassDeclaration }
    | { readonly kind: 'function'; readonly node: ts.FunctionLikeDeclaration }
    | {
          readonly kind: 'import';
          readonly file: string;
          readonly module: string;
          readonly name: string;
      }
    | { readonly kind: 'iterated'; readonly node: ts.Expression }
    | { readonly kind: 'opaque' }
    | { readonly kind: 'parameter'; readonly node: ts.ParameterDeclaration }
    | { readonly kind: 'value'; readonly node: ts.Expression }
    | { readonly kind: 'variable'; readonly node: ts.VariableDeclaration };

const opaque: Binding = { kind: 'opaque' };

function binds(name: ts.BindingName, text: string): boolean {
    if (ts.isIdentifier(name)) {
        return name.text === text;
    }
    return name.elements.some(
        (element) => !ts.isOmittedExpression(element) && binds(element.name, text),
    );
}

// value: whether a variable is declared `const`.
export function constant(node: ts.VariableDeclaration): boolean {
    const list = node.parent;
    return (
        ts.isVariableDeclarationList(list) &&
        list.getFirstToken()?.kind === ts.SyntaxKind.ConstKeyword
    );
}

function moduleOf(statement: ts.ExportDeclaration | ts.ImportDeclaration): string {
    const named = statement.moduleSpecifier;
    return named !== undefined && ts.isStringLiteral(named) ? named.text : '';
}

function importBinding(statement: ts.ImportDeclaration, text: string): Binding | undefined {
    const clause = statement.importClause;
    if (clause === undefined || clause.phaseModifier === ts.SyntaxKind.TypeKeyword) {
        return undefined;
    }
    const at = {
        file: statement.getSourceFile().fileName,
        kind: 'import',
        module: moduleOf(statement),
    } as const;
    if (clause.name?.text === text) {
        return { ...at, name: 'default' };
    }
    const bound = clause.namedBindings;
    if (bound !== undefined && ts.isNamespaceImport(bound)) {
        return bound.name.text === text ? { ...at, name: '*' } : undefined;
    }
    const element = bound?.elements.find((each) => !each.isTypeOnly && each.name.text === text);
    return element === undefined
        ? undefined
        : { ...at, name: (element.propertyName ?? element.name).text };
}

function declaredBinding(statement: ts.Statement, text: string): Binding | undefined {
    if (ts.isFunctionDeclaration(statement)) {
        return statement.name?.text === text ? { kind: 'function', node: statement } : undefined;
    }
    if (ts.isClassDeclaration(statement)) {
        return statement.name?.text === text ? { kind: 'class', node: statement } : undefined;
    }
    const named = ts.isEnumDeclaration(statement) || ts.isModuleDeclaration(statement);
    return named && statement.name.text === text ? opaque : undefined;
}

function statementBinding(statement: ts.Statement, text: string): Binding | undefined {
    if (ts.isVariableStatement(statement)) {
        const found = statement.declarationList.declarations.find((each) => binds(each.name, text));
        return found === undefined ? undefined : { kind: 'variable', node: found };
    }
    if (ts.isImportDeclaration(statement)) {
        return importBinding(statement, text);
    }
    return declaredBinding(statement, text);
}

function listed(
    list: ts.ForInitializer | undefined,
    text: string,
): ts.VariableDeclaration | undefined {
    return list !== undefined && ts.isVariableDeclarationList(list)
        ? list.declarations.find((each) => binds(each.name, text))
        : undefined;
}

function loopBinding(scope: ts.IterationStatement, text: string): Binding | undefined {
    if (ts.isForOfStatement(scope)) {
        return listed(scope.initializer, text) === undefined
            ? undefined
            : { kind: 'iterated', node: scope.expression };
    }
    if (ts.isForInStatement(scope)) {
        return listed(scope.initializer, text) === undefined ? undefined : opaque;
    }
    const found = ts.isForStatement(scope) ? listed(scope.initializer, text) : undefined;
    return found === undefined ? undefined : { kind: 'variable', node: found };
}

function functionBinding(scope: ts.SignatureDeclaration, text: string): Binding | undefined {
    const parameter = scope.parameters.find((each) => binds(each.name, text));
    if (parameter !== undefined) {
        return { kind: 'parameter', node: parameter };
    }
    return ts.isFunctionExpression(scope) && scope.name?.text === text
        ? { kind: 'function', node: scope }
        : undefined;
}

function blockBinding(statements: readonly ts.Statement[], text: string): Binding | undefined {
    for (const statement of statements) {
        const found = statementBinding(statement, text);
        if (found !== undefined) {
            return found;
        }
    }
    return undefined;
}

function scopeBinding(scope: ts.Node, text: string): Binding | undefined {
    if (ts.isFunctionLike(scope)) {
        return functionBinding(scope, text);
    }
    if (ts.isCatchClause(scope)) {
        const caught = scope.variableDeclaration;
        return caught !== undefined && binds(caught.name, text) ? opaque : undefined;
    }
    if (ts.isIterationStatement(scope, false)) {
        return loopBinding(scope, text);
    }
    const holds =
        ts.isBlock(scope) ||
        ts.isSourceFile(scope) ||
        ts.isModuleBlock(scope) ||
        ts.isCaseClause(scope) ||
        ts.isDefaultClause(scope);
    return holds ? blockBinding(scope.statements, text) : undefined;
}

// invariant: a name is read as the scopes around it declare it, the innermost first, up to its module; a name no
// scope declares is the runtime's, and `undefined` for it.
export function bindingOf(name: ts.Identifier): Binding | undefined {
    for (let up: ts.Node | undefined = name.parent; up !== undefined; up = up.parent) {
        const found = scopeBinding(up, name.text);
        if (found !== undefined) {
            return found;
        }
    }
    return undefined;
}

function exportsItself(statement: ts.Statement): boolean {
    const declares =
        ts.isVariableStatement(statement) ||
        ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement);
    return (
        declares &&
        (ts.getModifiers(statement) ?? []).some((each) => each.kind === ts.SyntaxKind.ExportKeyword)
    );
}

function listedExport(statement: ts.ExportDeclaration, name: string): Binding | undefined {
    const clause = statement.exportClause;
    const element =
        clause !== undefined && ts.isNamedExports(clause) && !statement.isTypeOnly
            ? clause.elements.find((each) => each.name.text === name)
            : undefined;
    if (element === undefined) {
        return undefined;
    }
    const local = (element.propertyName ?? element.name).text;
    if (statement.moduleSpecifier !== undefined) {
        const file = statement.getSourceFile().fileName;
        return { file, kind: 'import', module: moduleOf(statement), name: local };
    }
    return blockBinding(statement.getSourceFile().statements, local);
}

function exportedStatement(statement: ts.Statement, name: string): Binding | undefined {
    if (exportsItself(statement)) {
        return statementBinding(statement, name);
    }
    if (ts.isExportAssignment(statement)) {
        return name === 'default' ? { kind: 'value', node: statement.expression } : undefined;
    }
    return ts.isExportDeclaration(statement) ? listedExport(statement, name) : undefined;
}

// value: what a module exports by a name, followed to its declaration in that module.
export function exportedBy(source: ts.SourceFile, name: string): Binding | undefined {
    for (const statement of source.statements) {
        const found = exportedStatement(statement, name);
        if (found !== undefined) {
            return found;
        }
    }
    return undefined;
}
