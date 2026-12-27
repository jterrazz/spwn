import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');

// value: a machine named in a command a person is given, by a value the source puts there.
const named = /--on \$\{(?!pasted\()[^}]*\}/gu;

// value: a name that is already quoted where it is read, by its file.
const quoted = new Map([
    ['packages/extensions/machines/accounts/internal/application/signins.ts', `--on \${target}`],
]);

describe('pasted', () => {
    test('every command a face prints names its machine as a shell reads it', () => {
        // Given - the sources of the engine and of its extensions, and of the command line
        const sources = ['apps/cli', 'packages/core', 'packages/extensions']
            .flatMap((folder) => [...new Bun.Glob(`${folder}/**/*.ts`).scanSync(root)])
            .filter((file) => !/\.test\.ts$|__setup__|\/specs\/|node_modules/u.test(file));

        // When - each is read for a machine put in a command
        const bare = sources.flatMap((file) =>
            [...readFileSync(join(root, file), 'utf8').matchAll(named)]
                .map(([found]) => found)
                .filter((found) => quoted.get(file) !== found)
                .map((found) => `${file}: ${found}`),
        );

        // Then - none is put there as it is: a space or a quote in a name would make another command
        expect([sources.length > 0, bare]).toStrictEqual([true, []]);
    });
});
