import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createSystem, git, realKernel } from '../../../composition.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';
import { context } from '../../__setup__/plan.ts';
import { Recorded, thrown, words } from '../../__setup__/runner.adapter.ts';
import { found, overFiles, plainly, unreached } from '../__setup__/repository.ts';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

describe('git', () => {
    test('testGitReachesAnAddressOverHttpsOrSshAlone', async () => {
        // Given - addresses git would reach by a transport run as a program, a local file, a path, an option
        const runner = new Recorded({});
        const copies = git(runner, found, places.place(), { at: '/copies', locks: unreached });
        const copy = join(places.place(), 'copy');
        const addresses = [
            'ext::sh -c touch% /tmp/owned',
            'file:///srv/tools.git',
            '/srv/tools.git',
            './tools',
            '--upload-pack=touch /tmp/owned',
            'fd::17',
            'git://github.com/acme/tools.git',
            'http://github.com/acme/tools.git',
        ];

        // When - each is cloned and fetched
        const told = await Promise.all(
            addresses.flatMap((address) => [
                thrown(async () => {
                    await copies.clone(context, address, copy);
                }),
                thrown(async () => await copies.fetch(context, address, copy)),
            ]),
        );

        // Then - each was refused, and git never ran
        expect(told.every((error) => error !== undefined)).toBe(true);
        expect(words(runner.asked())).toStrictEqual([]);
    });

    test('testGitRunsAsOneFixedCommandWithNoneOfTheOwnersConfiguration', async () => {
        // Given - a home of the proof's own
        const runner = new Recorded({});
        const home = places.place();
        const typed = git(runner, found, home, { at: '/copies', locks: unreached });

        // When - an address over https is cloned
        await thrown(async () => {
            await typed.clone(context, 'https://github.com/acme/tools.git', '/copies/tools');
        });

        // Then - git ran once, led by words that turn hooks and his attributes off, https and ssh alone, env whole
        const asked = runner.asked();
        expect(words(asked)).toStrictEqual([
            [
                'git',
                '-c',
                'core.hooksPath=/dev/null',
                '-c',
                'core.attributesFile=/dev/null',
                '-c',
                'protocol.allow=never',
                '-c',
                'protocol.https.allow=always',
                '-c',
                'protocol.ssh.allow=always',
                'clone',
                '--quiet',
                '--no-checkout',
                '--no-tags',
                '--',
                'https://github.com/acme/tools.git',
                '/copies/tools',
            ],
        ]);
        expect(asked[0]?.env).toStrictEqual([
            'GIT_CONFIG_NOSYSTEM=1',
            'GIT_CONFIG_GLOBAL=/dev/null',
            'GIT_ALLOW_PROTOCOL=https:ssh',
            'GIT_TERMINAL_PROMPT=0',
            'GIT_ASKPASS=/usr/bin/false',
            'SSH_ASKPASS=/usr/bin/false',
            'GIT_SSH_COMMAND=ssh -o BatchMode=yes',
            `PATH=${found}`,
            `HOME=${home}`,
            'GIT_CEILING_DIRECTORIES=/copies',
        ]);
    });
});

onGuest('git on the real system', () => {
    test('testAHookOfAHostileCopyNeverRuns', async () => {
        // Given - a copy whose `post-checkout` hook writes a file, and a home whose configuration names that hook
        const { programs } = createSystem(realKernel(ending));
        const [home, ceiling] = [places.place(), places.place()];
        const copy = join(ceiling, 'acme');
        mkdirSync(copy);
        const marker = join(places.place(), 'hooked');
        await plainly(programs, copy, home, 'init', '--quiet');
        writeFileSync(join(copy, 'plugins.yaml'), 'kind: plugin\n', { mode: 0o644 });
        await plainly(programs, copy, home, 'add', 'plugins.yaml');
        await plainly(programs, copy, home, 'commit', '--quiet', '--no-verify', '-m', 'one');
        const commit = await plainly(programs, copy, home, 'rev-parse', 'HEAD');
        const hooks = join(copy, '.git', 'hooks');
        writeFileSync(join(hooks, 'post-checkout'), `#!/bin/sh\ntouch ${marker}\n`, {
            mode: 0o755,
        });
        writeFileSync(join(home, '.gitconfig'), `[core]\n\thooksPath = ${hooks}\n`, {
            mode: 0o644,
        });
        const typed = await overFiles(programs, home, ceiling);

        // When - the commit is checked out by the typed program
        await typed.checkout(context, copy, commit);

        // Then - no hook ran
        expect(existsSync(marker)).toBe(false);
    });

    test('testGitNeverClimbsOutOfACopy', async () => {
        // Given - a repository above a folder of copies, and a copy in it that holds none
        const { programs } = createSystem(realKernel(ending));
        const [home, above] = [places.place(), places.place()];
        await plainly(programs, above, home, 'init', '--quiet');
        await plainly(
            programs,
            above,
            home,
            'commit',
            '--quiet',
            '--allow-empty',
            '--no-verify',
            '-m',
            'above',
        );
        const copies = join(above, 'sources');
        const copy = join(copies, 'acme');
        mkdirSync(copy, { recursive: true });
        const typed = git(programs, found, home, { at: copies, locks: unreached });

        // When - the head of the copy is read
        const told = await thrown(async () => await typed.head(context, copy));

        // Then - it is a failure, never the repository above it
        expect(told).toBeInstanceOf(Error);
    });
});
