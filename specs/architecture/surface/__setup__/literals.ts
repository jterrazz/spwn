import ts from 'typescript';

function unwrapped(node: ts.Expression): ts.Expression {
    return ts.isAsExpression(node) ||
        ts.isSatisfiesExpression(node) ||
        ts.isParenthesizedExpression(node)
        ? unwrapped(node.expression)
        : node;
}

// value: the literal a const is written with, when it is one: a text, a number or a truth.
export function literalOf(given: ts.Expression | undefined): string | undefined {
    if (given === undefined) {
        return undefined;
    }
    const node = unwrapped(given);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        return JSON.stringify(node.text);
    }
    if (ts.isNumericLiteral(node)) {
        return node.text;
    }
    if (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand)) {
        return `-${node.operand.text}`;
    }
    return node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword
        ? node.getText()
        : undefined;
}

// value: each member of a const written as an object, one line each, sorted: its literal, or that it holds a value.
export function membersOf(given: ts.Expression | undefined): readonly string[] {
    const node = given === undefined ? undefined : unwrapped(given);
    if (node === undefined || !ts.isObjectLiteralExpression(node)) {
        return [];
    }
    return node.properties
        .map((property) => {
            const name = property.name?.getText() ?? '...';
            const value = ts.isPropertyAssignment(property)
                ? literalOf(property.initializer)
                : undefined;
            return `    .${name} = ${value ?? 'a value'}`;
        })
        .toSorted();
}

// value: the initializer of a top-level const of a file, by its name.
export function initializerOf(source: ts.SourceFile, name: string): ts.Expression | undefined {
    return source.statements
        .filter(ts.isVariableStatement)
        .flatMap((statement) => statement.declarationList.declarations)
        .find((one) => ts.isIdentifier(one.name) && one.name.text === name)?.initializer;
}

// value: the names a top-level statement declares.
export function namesOf(statement: ts.Statement): readonly string[] {
    if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.flatMap((one) =>
            ts.isIdentifier(one.name) ? [one.name.text] : [],
        );
    }
    const declares =
        ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isEnumDeclaration(statement);
    return declares && statement.name !== undefined ? [statement.name.text] : [];
}

// value: whether a symbol is an import or an export of another, whose declaration is elsewhere.
export function isAlias(symbol: ts.Symbol): boolean {
    return (symbol.declarations ?? []).some(
        (one) =>
            ts.isImportSpecifier(one) ||
            ts.isExportSpecifier(one) ||
            ts.isImportClause(one) ||
            ts.isNamespaceImport(one) ||
            ts.isNamespaceExport(one) ||
            ts.isImportEqualsDeclaration(one),
    );
}

// value: whether an identifier names a member or a parameter where it stands, which no declaration is reached by.
export function ownName(node: ts.Identifier): boolean {
    const up = node.parent;
    return (
        (ts.isPropertySignature(up) ||
            ts.isPropertyDeclaration(up) ||
            ts.isMethodSignature(up) ||
            ts.isMethodDeclaration(up) ||
            ts.isParameter(up) ||
            ts.isTypeParameterDeclaration(up)) &&
        up.name === node
    );
}
