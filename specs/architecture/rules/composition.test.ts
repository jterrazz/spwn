import { join } from 'node:path';
import ts from 'typescript';

import { filesOf, filesOnDisk, readOnce } from '../../__setup__/files.ts';
import { literal } from '../__setup__/member.ts';
import { coreFile } from '../__setup__/place.ts';
import { bindingOf, constant } from '../__setup__/scope.ts';
import { nodesOf, productFiles, sourceOf } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';

const root = join(import.meta.dir, '../../..');
const tree = load(readOnce(filesOnDisk(root)));

function named(node: ts.Node, name: string): boolean {
    return (ts.isIdentifier(node) ? node.text : literal(node)) === name;
}

function userOf(options: ts.Expression | undefined): string | undefined {
    if (options === undefined) {
        return undefined;
    }
    const binding = ts.isIdentifier(options) ? bindingOf(options) : undefined;
    const value =
        binding?.kind === 'variable' && constant(binding.node) ? binding.node.initializer : options;
    if (value === undefined || !ts.isObjectLiteralExpression(value)) {
        return undefined;
    }
    const user = value.properties.findLast(
        (field) =>
            ts.isSpreadAssignment(field) ||
            ts.isComputedPropertyName(field.name) ||
            named(field.name, 'user'),
    );
    if (user === undefined || !ts.isPropertyAssignment(user) || !named(user.name, 'user')) {
        return undefined;
    }
    return literal(user.initializer);
}

function logins(source: ts.SourceFile) {
    return nodesOf(source)
        .filter(ts.isCallExpression)
        .flatMap((call) => {
            if (!ts.isIdentifier(call.expression)) {
                return [];
            }
            const target = bindingOf(call.expression);
            return target?.kind === 'import' && target.name === 'guestDial'
                ? [userOf(call.arguments[1])]
                : [];
        });
}

describe('composition', () => {
    test('the guest dial receives the admin login', () => {
        // Given - the composition root that connects the machine host to the link
        const source = sourceOf(tree, coreFile);

        // Then - the account at the call site is the one the guest expects
        expect(logins(source)).toStrictEqual(['admin']);
    });

    test('a declaration left behind cannot disguise a different login at the call site', () => {
        // Given - an aliased import and two possible login objects
        const sample = filesOf({
            [coreFile]: `
                import { guestDial as dial } from './engine/link/composition.ts';
                const guestLogin = { user: 'admin' };
                const other = { user: 'operator' };
                dial(key, other);
            `,
        });

        // When - read the options actually passed to the link
        const users = logins(sourceOf(load(sample), coreFile));

        // Then - the unused declaration contributes no login
        expect(users).toStrictEqual(['operator']);
    });

    test('machine code has no vault delivery capability and the core sets no journal retention', () => {
        // Given - the composition and the product code of every machine brick
        const machines = productFiles(tree).filter((file) =>
            file.startsWith('packages/core/machine/'),
        );
        const core = nodesOf(sourceOf(tree, coreFile));

        // When - inspect code, ignoring words in comments and test fixtures
        const delivery = [coreFile, ...machines].filter((file) =>
            nodesOf(sourceOf(tree, file)).some((node) => named(node, 'deliver')),
        );
        const retention = core.filter((node) => named(node, 'keep')).map((node) => node.getText());

        // Then - the inventory includes the host and neither capability appears in the wiring
        expect(machines).toContain('packages/core/machine/machine/composition.ts');
        expect(delivery).toStrictEqual([]);
        expect(retention).toStrictEqual([]);
    });
});
