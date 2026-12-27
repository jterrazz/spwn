import { judged } from './__setup__/planted.ts';
import { unplayedFile } from './__setup__/played.ts';

const stale = (file: string): string =>
    `${unplayedFile} names ${file}, which a job runs or makes, which is gone or which is named twice: remove the line`;

describe('listed', () => {
    test('a line of the list is red once a job runs its file, twice named, or with no reason above it', () => {
        // Given - a list that names a silent file, one a job runs, and a file before any reason
        const found = judged({
            'other/d.test.ts': '',
            [unplayedFile]:
                '    other/d.test.ts\nnobody: no job holds it\n    other/d.test.ts\n    other/d.test.ts\n    packages/core/a/a.test.ts\n',
        });

        // Then - the silent file is held, and each wrong line is named
        expect(found).toStrictEqual([
            stale('other/d.test.ts'),
            stale('packages/core/a/a.test.ts'),
            `${unplayedFile} holds a line that says neither who runs what and why, nor a file, nor a target:     other/d.test.ts`,
        ]);
    });
});
