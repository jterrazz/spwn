import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { onlyReworded, sumsOf } from './__setup__/sums.ts';

const root = join(import.meta.dirname, '../../../..');

function parsed(path: string): Readonly<Record<string, unknown>> {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof value === 'object' && value !== null ? { ...value } : {};
}

const shipped = parsed(join(import.meta.dirname, 'shipped.json'));

// invariant: a machine records the sum of each whole file a plugin takes from the store, its install script too, so one
// new word makes it refuse its night and install the plugin again. A file a release shipped waits for a change of what it does before its words change. The
// release is read from the sums recorded of it, never from git: a checkout may hold no history, and an old tag of the
// same name.
describe('worded', () => {
    test('no file of the store that the last release shipped changes by its words alone', () => {
        // Given - the files of that release the store still has
        const lines: unknown[] = Array.isArray(shipped.files) ? shipped.files : [];
        const files = lines
            .map((line) => String(line).split(' '))
            .map(([file = '', does = '', path = '']) => ({ path, sums: `${file} ${does}` }))
            .filter(({ path }) => existsSync(join(root, path)));

        // Then - each is as it was shipped, or does something else
        const reworded = files.filter(({ path, sums }) =>
            onlyReworded(sums, path, readFileSync(join(root, path), 'utf8')),
        );
        expect(files.length).toBeGreaterThan(80);
        expect(reworded.map(({ path }) => path)).toStrictEqual([]);
    });

    test('the sums are those of the version the command line says', () => {
        // Given - what to run at a release, once its version is committed
        const renew = 'pnpm --filter @spwn/store record <commit of the release>';

        const { version } = parsed(join(root, 'app/cli/package.json'));

        // Then - a new version has its sums recorded
        expect({ renew, version: shipped.version }).toStrictEqual({ renew, version });
    });

    test.each([
        ['a new sentence', (file: string) => file.replace('Before.', 'After.'), true],
        ['a new sentence of a skill', (file: string) => file.replace('B.', 'C.'), true],
        ['a comment', (file: string) => `# why\n${file}`, true],
        ['a new pin', (file: string) => file.replace('c1', 'c2'), false],
        ['nothing', (file: string) => file, false],
    ])('a file changed by %s is told apart', (_, change, alone) => {
        // Given - a file as it was shipped
        const file = "summary: 'Before.'\nskills:\n    - { name: a, summary: 'B.', ref: c1 }\n";

        // Then - it is said changed by its words alone, or not
        expect(onlyReworded(sumsOf('a.yaml', file), 'a.yaml', change(file))).toBe(alone);
    });

    test.each([
        ['a new comment', (file: string) => file.replace('# why', '# because'), true],
        ['a comment and a blank line more', (file: string) => `${file}\n    # done\n`, true],
        ['a new command', (file: string) => file.replace('chmod 700', 'chmod 755'), false],
        ['another shell', (file: string) => file.replace('#!/bin/sh', '#!/bin/bash'), false],
        ['a line of what it writes', (file: string) => file.replace('# told', '# said'), false],
        ['nothing', (file: string) => file, false],
    ])('a script changed by %s is told apart', (_, change, alone) => {
        // Given - a script as it was shipped, which writes a file that holds a line like a comment
        const file =
            "#!/bin/sh\n# why\nset -eu\n    cat > it <<'END'\n# told\nEND\n# why\nchmod 700 it\n";

        // Then - it is said changed by its words alone, or not
        expect(onlyReworded(sumsOf('install.sh', file), 'install.sh', change(file))).toBe(alone);
    });
});
