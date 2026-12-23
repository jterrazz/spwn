import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');

// value: the files that reach the vault's delivery of a secret, none of which hands the value to a machine.
const reaching = [
    'core/engine/engine/composition.ts',
    'core/engine/engine/internal/application/reach.ts',
    'core/engine/engine/internal/application/spaces.ts',
    'core/engine/vault/composition.ts',
    'core/engine/vault/internal/application/vault.ts',
];

describe('delivered', () => {
    test('a file that comes to reach the delivery of a secret hands it as the input of a command, then joins the list', () => {
        // Given - every file of the programs that names the delivery in its code
        const found = ['core', 'extensions', 'app/engine', 'app/cli']
            .flatMap((zone) =>
                [...new Glob('**/*.ts').scanSync(join(root, zone))].map(
                    (path) => `${zone}/${path}`,
                ),
            )
            .filter((path) => !/\/(?:specs|__tests__|node_modules|dist)\//u.test(path))
            .filter((path) =>
                /^(?!\s*\/\/).*\bdeliver\b/imu.test(readFileSync(join(root, path), 'utf8')),
            );

        // Then - they are the ones read, before any of them runs a command with the value (`Machine.runGiven`)
        expect(found.toSorted()).toStrictEqual(reaching);
    });
});
