import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createSystem, git, realKernel } from '../../../composition.ts';
import type { Git, Locks } from '../../../contract/git.ts';
import type { Command, Ran, Runner } from '../../../contract/local.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';
import { context } from '../../__setup__/plan.ts';
import { Recorded, thrown, words } from '../../__setup__/runner.adapter.ts';

// value: the folders a proof finds git in, never the PATH of the process that runs it.
const found = '/usr/local/bin:/usr/bin:/bin';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: git run plainly in a folder, as a person would, to lay a repository for the proof.
async function plainly(
    programs: Runner,
    folder: string,
    home: string,
    ...args: readonly string[]
): Promise<string> {
    const ran = await programs.run(context, {
        args: ['-C', folder, ...args],
        env: [
            `PATH=${found}`,
            `HOME=${home}`,
            'GIT_CONFIG_NOSYSTEM=1',
            'GIT_AUTHOR_NAME=a',
            'GIT_AUTHOR_EMAIL=a@a',
            'GIT_COMMITTER_NAME=a',
            'GIT_COMMITTER_EMAIL=a@a',
        ],
        program: 'git',
    });
    if (ran.exit !== 0) {
        throw new Error(`git ${args.join(' ')}: ${ran.output} ${ran.errors}`);
    }
    return ran.output.trim();
}

// value: files no proof reaches: a proof that never lays a copy hands them, and any reach is its failure.
const unreached: Locks = {
    read: async () => await Promise.reject(new Error('no file is reached')),
    remove: async () => await Promise.reject(new Error('no file is reached')),
};

// value: git's typed program over the real files below the folder of the copies, opened for a state of the proof's
// own in its home.
async function overFiles(programs: Runner, home: string, ceiling: string): Promise<Git> {
    const told = await createSystem(realKernel(ending)).opened(join(home, 'state'), home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return git(programs, found, home, ceiling, await told.local.files(ceiling));
}

const first = { 'plugins/lint.yaml': 'kind: plugin\nsummary: Lint.\n' };
const second = {
    'plugins/lint.yaml': 'kind: plugin\nsummary: Lint, again.\n',
    'plugins/new.yaml': 'kind: plugin\nsummary: New.\n',
};

function laid(copy: string, files: Readonly<Record<string, string>>): void {
    for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(copy, name), text, { mode: 0o644 });
    }
}

// value: a copy of the proof's own under a folder of copies, a repository of two commits, the first holding a plugin
// and a list of files git ignores, the second changing the plugin and adding one; the copy left at the first.
async function twice(
    programs: Runner,
    home: string,
): Promise<{ readonly ceiling: string; readonly commits: readonly [string, string]; readonly copy: string }> {
    const ceiling = places.place();
    const copy = join(ceiling, 'acme');
    mkdirSync(join(copy, 'plugins'), { recursive: true });
    await plainly(programs, copy, home, 'init', '--quiet');
    laid(copy, { ...first, '.gitignore': '*.log\n' });
    await plainly(programs, copy, home, 'add', '--all');
    await plainly(programs, copy, home, 'commit', '--quiet', '--no-verify', '-m', 'one');
    const one = await plainly(programs, copy, home, 'rev-parse', 'HEAD');
    laid(copy, second);
    await plainly(programs, copy, home, 'add', '--all');
    await plainly(programs, copy, home, 'commit', '--quiet', '--no-verify', '-m', 'two');
    const two = await plainly(programs, copy, home, 'rev-parse', 'HEAD');
    await plainly(programs, copy, home, 'checkout', '--quiet', '--detach', one);
    return { ceiling, commits: [one, two], copy };
}

// value: a runner whose first run waits until it is let go, every other run going through at once.
class Holding implements Runner {
    readonly #programs: Runner;
    readonly #held: Promise<void>;
    #first = true;
    go: () => void = () => undefined;

    constructor(programs: Runner) {
        this.#programs = programs;
        this.#held = new Promise((resolve) => {
            this.go = resolve;
        });
    }

    readonly run = async (
        context: Parameters<Runner['run']>[0],
        command: Command,
    ): Promise<Ran> => {
        if (this.#first) {
            this.#first = false;
            await this.#held;
        }
        return await this.#programs.run(context, command);
    };
}

describe('git', () => {
    test('testGitReachesAnAddressOverHttpsOrSshAlone', async () => {
        // Given - addresses git would reach by a transport run as a program, a local file, a path, an option
        const runner = new Recorded({});
        const copies = git(runner, found, places.place(), '/copies', unreached);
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
        const typed = git(runner, found, home, '/copies', unreached);

        // When - an address over https is cloned
        await thrown(async () => {
            await typed.clone(context, 'https://github.com/acme/tools.git', '/copies/tools');
        });

        // Then - git ran once, led by words that turn hooks and the owner's attributes off and allow https and ssh alone,
        // in an environment whole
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

        // When - the commit is checked out by the typed program
        await (await overFiles(programs, home, ceiling)).checkout(context, copy, commit);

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
        const typed = git(programs, found, home, copies, unreached);

        // When - the head of the copy is read
        const told = await thrown(async () => await typed.head(context, copy));

        // Then - it is a failure, never the repository above it
        expect(told).toBeInstanceOf(Error);
    });

    // invariant: `status` says every file of a copy that differs from the commit it stands at, changed, added or
    // ignored, and a checkout, the step an update lays its commit by, leaves the copy holding that commit's files alone.
    test('a copy that holds a file its commit does not is said, and a checkout leaves the commit alone', async () => {
        // Given - a copy at its first commit, clean, then touched each way a file of it can be
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home);
        const typed = await overFiles(programs, home, ceiling);
        const touches = [
            (): void => {
                writeFileSync(join(copy, 'plugins/lint.yaml'), 'kind: plugin\nsummary: Edited.\n');
            },
            (): void => {
                writeFileSync(join(copy, 'plugins/evil.yaml'), 'kind: plugin\n');
            },
            (): void => {
                writeFileSync(join(copy, 'plugins/debug.log'), 'kept\n');
            },
        ];

        // When - each touch is said, then the copy checked out at the second commit as an update lays it, then said
        // again, and set back at the first
        const said: (readonly string[])[] = [await typed.status(context, copy)];
        const left: boolean[] = [];
        for (const touch of touches) {
            touch();
            said.push(await typed.status(context, copy));
            await typed.checkout(context, copy, commits[1]);
            said.push(await typed.status(context, copy));
            left.push(
                ['plugins/evil.yaml', 'plugins/debug.log'].some((name) =>
                    existsSync(join(copy, name)),
                ),
            );
            await typed.checkout(context, copy, commits[0]);
        }

        // Then - the clean copy says nothing, each touch is said by its file, and each checkout leaves nothing of it
        expect([said, left, await typed.head(context, copy)]).toStrictEqual([
            [
                [],
                [' M plugins/lint.yaml'],
                [],
                ['?? plugins/evil.yaml'],
                [],
                ['!! plugins/debug.log'],
                [],
            ],
            [false, false, false],
            commits[0],
        ]);
    });

    // invariant: a checkout cut short leaves the lock of the index and a tree mixed of two commits: `status` says it,
    // and the next checkout takes the lock away, as no run of git holds it, then lays its commit whole.
    test('a checkout cut short is said, and the next one lays its commit whole', async () => {
        // Given - a copy at its first commit that a checkout of the second, cut short, left with part of the second laid
        // and the lock of the index held
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home);
        const typed = await overFiles(programs, home, ceiling);
        laid(copy, { 'plugins/lint.yaml': second['plugins/lint.yaml'] });
        writeFileSync(join(copy, '.git/index.lock'), 'DIRC cut short');

        // When - the copy is said, then checked out at the second commit
        const mixed = await typed.status(context, copy);
        await typed.checkout(context, copy, commits[1]);

        // Then - the mixed tree was said, and the copy now stands at the second commit, holding its files alone
        expect([
            mixed,
            await typed.head(context, copy),
            await typed.status(context, copy),
            existsSync(join(copy, '.git/index.lock')),
            readFileSync(join(copy, 'plugins/new.yaml'), 'utf8'),
        ]).toStrictEqual([
            [' M plugins/lint.yaml'],
            commits[1],
            [],
            false,
            second['plugins/new.yaml'],
        ]);
    });

    // invariant: the lock of the index is never taken away while a run of git this program started on the copy is
    // going: the checkout then fails as git does, and the lock stays.
    test('a lock a run still going holds is never taken away', async () => {
        // Given - a copy whose index is locked while a run of git on it is going
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home);
        const holding = new Holding(programs);
        const told = await createSystem(realKernel(ending)).opened(join(home, 'state'), home);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        const typed = git(holding, found, home, ceiling, await told.local.files(ceiling));
        writeFileSync(join(copy, '.git/index.lock'), 'DIRC held');
        const going = typed.head(context, copy);

        // When - the copy is checked out at its second commit while that run goes
        const refused = await thrown(async () => {
            await typed.checkout(context, copy, commits[1]);
        });
        holding.go();
        await going;

        // Then - the checkout failed, and the lock is where it was
        expect([refused instanceof Error, existsSync(join(copy, '.git/index.lock'))]).toStrictEqual(
            [true, true],
        );
    });

    // invariant: the file of attributes the owner's home holds is never read: a checkout lays the bytes of the commit.
    test('the attributes of the owner never change the bytes a checkout lays', async () => {
        // Given - a copy whose plugin is gone from its folder, and a home whose attributes ask for every line to end
        // in a return
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home);
        mkdirSync(join(home, '.config/git'), { recursive: true });
        writeFileSync(join(home, '.config/git/attributes'), '* text eol=crlf\n');
        rmSync(join(copy, 'plugins/lint.yaml'));

        // When - the copy is checked out at its commit
        await (await overFiles(programs, home, ceiling)).checkout(context, copy, commits[0]);

        // Then - the plugin is laid as the commit holds it
        expect(readFileSync(join(copy, 'plugins/lint.yaml'), 'utf8')).toBe(first['plugins/lint.yaml']);
    });
});
