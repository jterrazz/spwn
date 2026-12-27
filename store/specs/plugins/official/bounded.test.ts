import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const plugins = join(import.meta.dir, '../../../machines/plugins');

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

    // invariant: git has no limit of its own, and reads the whole configuration of the person unless told not to: none, or the few
    // keys the script copied into a private file of its own.
    test.each(scripts)(
        'each clone of %s stops when it stalls, without the whole git configuration',
        (file) => {
            // Given - the script, and its lines that clone
            const script = readFileSync(join(plugins, file), 'utf8');
            const clones = script.split('\n').filter((line) => /^\s*git\s.*\bclone\s/u.test(line));

            // Then - none goes without its limits, nor with the configuration of the person
            expect(clones.filter((line) => !line.includes(' http.lowSpeedTime='))).toStrictEqual(
                [],
            );
            expect(
                clones.length === 0 ||
                    /\bGIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=(?:\/dev\/null|"\$tmp\/gitconfig") /u.test(
                        script,
                    ),
            ).toBe(true);
        },
    );
});
