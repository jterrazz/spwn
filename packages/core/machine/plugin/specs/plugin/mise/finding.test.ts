import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { findingOf, lookingFor, nowhere } from '../../../internal/application/finding.ts';

const homes: string[] = [];

// value: what the shells of a home say of a program `tool`: Spwn's own, whose PATH is given, and the account's own, a
// `sh` that first reads the file given.
function asked(file: string, path = '') {
    const home = mkdtempSync(join(tmpdir(), 'spwn-finding-'));
    homes.push(home);
    for (const [folder, version] of [
        ['own', 'v1.0.0'],
        ['theirs', 'v2.0.0'],
    ] as const) {
        mkdirSync(join(home, folder));
        writeFileSync(join(home, folder, 'tool'), `#!/bin/sh\necho ${version}\n`);
        chmodSync(join(home, folder, 'tool'), 0o755);
    }
    const shell = join(home, 'shell');
    writeFileSync(shell, `#!/bin/sh\n${file}\neval "$2"\n`);
    chmodSync(shell, 0o755);
    const account = /^u=.*\ns=.*\ns=.*$/mu;
    const words = lookingFor('tool').replace(account, `u=person; s="${shell}"`);
    const done = Bun.spawnSync(['/bin/sh', '-c', words], {
        env: { HOME: home, PATH: `${path === '' ? '' : `${join(home, path)}:`}/usr/bin:/bin` },
        timeout: 20_000,
    });
    const { answered, found } = findingOf(done.stdout.toString());
    return { answered, found: found.map((one) => ({ ...one, at: one.at.replace(home, '~') })) };
}

describe('finding', () => {
    afterEach(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test('each copy a shell finds is named with its version, once', () => {
        // Given - a shell that adds a folder of its own, as nvm does, and one that finds what Spwn finds
        const files = ['echo welcome; PATH="$HOME/theirs:$PATH"', 'PATH="$HOME/own:$PATH"'];

        // When - each is asked
        const [two, one] = files.map((file) => asked(file, 'own'));

        // Then - the first has two copies, the second one
        expect(two).toStrictEqual({
            answered: true,
            found: [
                { at: '~/own/tool', version: 'v1.0.0' },
                { at: '~/theirs/tool', version: 'v2.0.0' },
            ],
        });
        expect(one).toStrictEqual({
            answered: true,
            found: [{ at: '~/own/tool', version: 'v1.0.0' }],
        });
    });

    test('a shell that ends before it answers is said, and one that finds nothing says so', () => {
        // Given - a file that ends the shell, and one that adds nothing
        const files = ['exit 3', ':'];

        // When - each is asked
        const said = files.map((file) => asked(file));

        // Then - only the second answered
        expect(said).toStrictEqual([
            { answered: false, found: [] },
            { answered: true, found: [] },
        ]);
        expect(findingOf(nowhere)).toStrictEqual({ answered: true, found: [] });
    });
});
