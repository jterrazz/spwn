import ts from 'typescript';

// value: a member of an imported value the file reaches, `wire.vocabulary` of `import { wire }`, called, held or
// destructured; `whole` is the value itself, held where no member is read from it by a name the file writes.
export type Member = { readonly member: string; readonly module: string; readonly name: string };

export const whole = '*';

type Binding = { readonly module: string; readonly name: string };

export function literal(node: ts.Node | undefined): string | undefined {
    return node !== undefined &&
        (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
        ? node.text
        : undefined;
}

// value: the imported value an expression names, by its own name or as a member of an imported namespace.
function importedValue(
    bindings: ReadonlyMap<string, Binding>,
    node: ts.Expression,
): Binding | undefined {
    if (ts.isIdentifier(node)) {
        const binding = bindings.get(node.text);
        return binding?.name === '*' ? undefined : binding;
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
        const space = bindings.get(node.expression.text);
        return space?.name === '*' ? { module: space.module, name: node.name.text } : undefined;
    }
    return undefined;
}

function keyOf(node: ts.Node): string | undefined {
    return ts.isIdentifier(node) ? node.text : literal(node);
}

function accessed(bindings: ReadonlyMap<string, Binding>, node: ts.Node): readonly Member[] {
    if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) {
        return [];
    }
    const owner = importedValue(bindings, node.expression);
    const member = ts.isPropertyAccessExpression(node)
        ? node.name.text
        : literal(node.argumentExpression);
    return owner === undefined || member === undefined ? [] : [{ ...owner, member }];
}

function destructured(bindings: ReadonlyMap<string, Binding>, node: ts.Node): readonly Member[] {
    if (
        !ts.isVariableDeclaration(node) ||
        !ts.isObjectBindingPattern(node.name) ||
        node.initializer === undefined
    ) {
        return [];
    }
    const owner = importedValue(bindings, node.initializer);
    return owner === undefined
        ? []
        : node.name.elements.map((element) => ({
              ...owner,
              member:
                  element.dotDotDotToken === undefined
                      ? (keyOf(element.propertyName ?? element.name) ?? whole)
                      : whole,
          }));
}

function isNamedPart(node: ts.Node): boolean {
    const { parent } = node;
    return (
        (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
        ts.isImportSpecifier(parent) ||
        ts.isImportClause(parent) ||
        ts.isNamespaceImport(parent) ||
        ts.isExportSpecifier(parent)
    );
}

function isRead(node: ts.Node): boolean {
    const { parent } = node;
    return (
        (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
        (ts.isElementAccessExpression(parent) &&
            parent.expression === node &&
            literal(parent.argumentExpression) !== undefined) ||
        (ts.isVariableDeclaration(parent) &&
            parent.initializer === node &&
            ts.isObjectBindingPattern(parent.name))
    );
}

function held(bindings: ReadonlyMap<string, Binding>, node: ts.Node): readonly Member[] {
    if ((!ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node)) || isNamedPart(node)) {
        return [];
    }
    const owner = importedValue(bindings, node);
    return owner === undefined || isRead(node) ? [] : [{ ...owner, member: whole }];
}

// invariant: a member is reached by a dot, a literal key or destructuring, all read alike.
export function membersAt(
    bindings: ReadonlyMap<string, Binding>,
    node: ts.Node,
): readonly Member[] {
    return [...accessed(bindings, node), ...destructured(bindings, node), ...held(bindings, node)];
}
