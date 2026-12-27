import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');

// value: the files that hold a secret between the keychain and a machine: the one that opens it and hands it as the
// input of a command, and the one that asks this of it.
const reaching = [
    'packages/core/engine/vault/internal/application/handing.ts',
    'packages/core/engine/vault/internal/application/items.ts',
];

describe('delivered', () => {
    test('one file alone opens a secret of the vault, and it hands it as the input of a command, never as a word of one', () => {
        // Given - every file of the programs that opens a kept secret
        const found = ['packages/core', 'packages/extensions', 'apps/engine', 'apps/cli']
            .flatMap((zone) =>
                [...new Glob('**/*.ts').scanSync(join(root, zone))].map(
                    (path) => `${zone}/${path}`,
                ),
            )
            .filter((path) => !/\/(?:specs|__tests__|node_modules|dist)\//u.test(path))
            .filter((path) =>
                /#items\.open\(|#keys\.open\(/u.test(readFileSync(join(root, path), 'utf8')),
            );

        // Then - it is the one read, beside the keychain's own opening
        expect(found.toSorted()).toStrictEqual(reaching);
        const source = readFileSync(join(root, reaching[0] ?? ''), 'utf8');
        expect(source).toContain('giving(secret), input)');
    });
});
