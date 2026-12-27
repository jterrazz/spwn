import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const core = fileURLToPath(new URL('../../../packages/core/', import.meta.url));

// value: each brick of the Machine space, by the functions `packages/core/core.ts` composes it through, as that file names them.
const composers: Readonly<Record<string, readonly string[]>> = {
    hypervisor: ['opener'],
    image: ['ownImages'],
    machine: ['own', 'pairedMacs', 'creationOf'],
    machinefile: ['machinefile', 'forFleet', 'declared'],
    overview: ['overview'],
    plugin: ['plugin'],
    setting: ['setting', 'forgetting'],
    setup: ['setup', 'here'],
};

function named(node: ts.Node): string {
    if (ts.isIdentifier(node)) {
        return node.text;
    }
    if (ts.isPropertyAccessExpression(node)) {
        return node.name.text;
    }
    if (ts.isCallExpression(node)) {
        return named(node.expression);
    }
    return '';
}

function functions(source: ts.SourceFile): ReadonlyMap<string, ts.FunctionDeclaration> {
    const found = new Map<string, ts.FunctionDeclaration>();
    source.forEachChild((node) => {
        if (ts.isFunctionDeclaration(node) && node.name !== undefined) {
            found.set(node.name.text, node);
        }
    });
    return found;
}

function returnedFields(declared: ts.FunctionDeclaration | undefined): readonly string[] {
    const fields: string[] = [];
    const visit = (node: ts.Node): void => {
        if (
            ts.isReturnStatement(node) &&
            node.expression !== undefined &&
            ts.isObjectLiteralExpression(node.expression)
        ) {
            fields.push(
                ...node.expression.properties.map((property) => named(property.name ?? property)),
            );
        }
        node.forEachChild(visit);
    };
    if (declared !== undefined) {
        visit(declared);
    }
    return fields;
}

// value: the names one argument hands: the fields of an object, those of a spread object or of what a function of
// the file it spreads returns, and the name of any other value but the context every call is asked under.
function handedBy(
    argument: ts.Expression,
    declared: ReadonlyMap<string, ts.FunctionDeclaration>,
): readonly string[] {
    if (ts.isObjectLiteralExpression(argument)) {
        return argument.properties.flatMap((property) => {
            if (ts.isSpreadAssignment(property)) {
                return handedBy(property.expression, declared);
            }
            return property.name === undefined ? [] : [named(property.name)];
        });
    }
    if (ts.isParenthesizedExpression(argument)) {
        return handedBy(argument.expression, declared);
    }
    if (ts.isConditionalExpression(argument)) {
        return [
            ...handedBy(argument.whenTrue, declared),
            ...handedBy(argument.whenFalse, declared),
        ];
    }
    if (ts.isCallExpression(argument) && declared.has(named(argument.expression))) {
        return returnedFields(declared.get(named(argument.expression)));
    }
    if (ts.isArrayLiteralExpression(argument)) {
        return [];
    }
    const name = named(argument);
    return name === 'undefined' || name === 'context' ? [] : [name];
}

// value: what `packages/core/core.ts` hands each brick of the Machine space, by every call of its composers.
function handedIn(): ReadonlyMap<string, readonly string[]> {
    const file = `${core}core.ts`;
    const source = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
    );
    const declared = functions(source);
    const handed = new Map<string, Set<string>>();
    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
            const callee = node.expression.text;
            for (const [brick, names] of Object.entries(composers)) {
                if (names.includes(callee)) {
                    const held = handed.get(brick) ?? new Set<string>();
                    for (const name of node.arguments.flatMap((argument) =>
                        handedBy(argument, declared),
                    )) {
                        held.add(name);
                    }
                    handed.set(brick, held);
                }
            }
        }
        node.forEachChild(visit);
    };
    visit(source);
    return new Map(
        [...handed]
            .toSorted(([a], [b]) => a.localeCompare(b))
            .map(([brick, names]) => [brick, [...names].toSorted()]),
    );
}

// value: the list `handed:` of a brick's declaration, empty when it has none.
function declaredHanded(brick: string): readonly string[] {
    const lines = readFileSync(`${core}machine/${brick}/brick.yaml`, 'utf8').split('\n');
    const start = lines.indexOf('handed:');
    if (start === -1) {
        return [];
    }
    const items = lines.slice(start + 1);
    const end = items.findIndex((line) => !line.startsWith('    - '));
    return items
        .slice(0, end === -1 ? items.length : end)
        .map((line) => line.slice('    - '.length))
        .toSorted();
}

describe('handed', () => {
    test('each brick of the Machine space declares in its brick.yaml what packages/core/core.ts hands it, no more and no less', () => {
        // Given - what core.ts hands each brick, read from its calls
        const handed = handedIn();

        // Then - each brick's handed: is that list
        const declared = Object.fromEntries(
            Object.keys(composers).map((brick) => [brick, declaredHanded(brick)]),
        );
        expect(Object.fromEntries(handed)).toStrictEqual(declared);
    });
});
