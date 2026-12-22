import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { recorded, refused, root } from './__setup__/released.ts';

const read = (): string => readFileSync(join(root, recorded), 'utf8');

// invariant: a release ships the store whose sums it holds, or a machine takes a plugin the next proof knows nothing of.
describe('recorded', () => {
    const sums = { commit: 'c1', files: ['f1 d1 a.yaml', 'f2 d2 b.sh'], version: '0.2.0' };

    test('a commit that holds the store and the version recorded may be released', () => {
        // Given - the commit of the version, then the one of its sums
        // Then - nothing stands in the way
        expect(refused(sums, sums, { ...sums, commit: 'c2' })).toStrictEqual([]);
    });

    test('a commit whose store or version moved since is refused, and each file is named', () => {
        // Given - a file changed, one added and one removed after the sums were recorded
        const tagged = { commit: 'c2', files: ['f3 d1 a.yaml', 'f4 d4 c.sh'], version: '0.3.0' };

        // Then - all three are named, and the version
        expect(refused(sums, sums, tagged)).toStrictEqual([
            'Commit c2 is not as recorded:',
            '  the version: 0.2.0 recorded, 0.3.0 there',
            '  a.yaml',
            '  b.sh',
            '  c.sh',
        ]);
    });

    test('sums that are not those of the commit they name are refused', () => {
        // Given - sums written by hand
        const theirs = { ...sums, files: ['f1 d1 a.yaml', 'f9 d9 b.sh'] };

        // Then - the file is named
        expect(refused(sums, theirs, sums)).toStrictEqual([
            'Commit c1 is not as recorded:',
            '  b.sh',
        ]);
    });

    test.each(['record', 'recorded'])('%s with no commit named does nothing', (call) => {
        // Given - the sums as they are
        const before = read();

        // When - it is run with no commit
        const ran = Bun.spawnSync(['bun', join(import.meta.dirname, `__setup__/${call}.ts`)]);

        // Then - it asks for one, and the sums stand
        expect([ran.exitCode, ran.stderr.toString()]).toStrictEqual([
            2,
            `Name the commit: pnpm --filter @spwn/store ${call} <commit>\n`,
        ]);
        expect(read()).toBe(before);
    });
});
