import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const plugins = join(import.meta.dir, '../../../plugins');

const scripts = readdirSync(plugins, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('scripts/install.sh'))
    .toSorted();

describe('bounded', () => {
    // invariant: a server that never ends its answer, or never stops it, holds no install of the store for ever.
    test.each(scripts)('each fetch of %s has a time limit and a size limit', (file) => {
        // Given - the lines of the script that fetch
        const fetches = readFileSync(join(plugins, file), 'utf8')
            .split('\n')
            .filter((line) => /(?:^|\s)curl\s/u.test(line));

        // Then - none goes without its limits
        const unbounded = fetches.filter(
            (line) =>
                !['--connect-timeout', '--max-time', '--max-filesize'].every((word) =>
                    line.includes(` ${word} `),
                ),
        );
        expect(unbounded).toStrictEqual([]);
    });
});
