import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Places } from '../../../__tests__/environment/installed.ts';
import { context } from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import {
    filesBelow,
    first,
    found,
    laid,
    overFiles,
    second,
    twice,
} from '../../../__tests__/typed/repository.ts';
import { createSystem, git, realKernel } from '../../../composition.ts';
import type { Command, Ran, Runner } from '../../../contract/local.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/support/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: a runner whose first run waits until it is let go, every other run going through at once.
class Holding implements Runner {
    readonly #programs: Runner;
    readonly #held: PromiseWithResolvers<boolean>;
    #first = true;

    constructor(programs: Runner) {
        this.#programs = programs;
        this.#held = Promise.withResolvers<boolean>();
    }

    go(): void {
        this.#held.resolve(true);
    }

    readonly run = async (asked: Context, command: Command): Promise<Ran> => {
        if (this.#first) {
            this.#first = false;
            await this.#held.promise;
        }
        return await this.#programs.run(asked, command);
    };
}

onGuest('a copy on the real git', () => {
    // invariant: the first git of a fresh machine takes seconds to start, and none after it does: that one start has a
    // limit of its own here, before the proofs that are held to the limit of every test.
    test('the first git of a fresh machine lays a copy of two commits', async () => {
        // Given - a machine where no git may have run yet
        const { programs } = createSystem(realKernel(ending));

        // When - a repository of two commits is laid
        const { commits } = await twice(programs, places.place(), places);

        // Then - each commit has a name of its own
        expect(new Set(commits).size).toBe(2);
    }, 60_000);

    // invariant: `status` says every file of a copy that differs from the commit it stands at, changed, added or
    // ignored, and a checkout, the step an update lays its commit by, leaves the copy holding that commit's files alone.
    test('a copy that holds a file its commit does not is said, and a checkout leaves the commit alone', async () => {
        // Given - a copy at its first commit, clean, then touched each way a file of it can be
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home, places);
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

        // When - each touch is said, checked out at the second commit as an update lays it, said again, set back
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
        // Given - a copy a checkout of its second commit, cut short, left part laid and the lock of the index held
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home, places);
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
        const { ceiling, commits, copy } = await twice(programs, home, places);
        const holding = new Holding(programs);
        const typed = git(holding, found, home, {
            at: ceiling,
            locks: await filesBelow(home, ceiling),
        });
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
        // Given - a copy whose plugin is gone, and a home whose attributes end every line in a return
        const { programs } = createSystem(realKernel(ending));
        const home = places.place();
        const { ceiling, commits, copy } = await twice(programs, home, places);
        mkdirSync(join(home, '.config/git'), { recursive: true });
        writeFileSync(join(home, '.config/git/attributes'), '* text eol=crlf\n');
        rmSync(join(copy, 'plugins/lint.yaml'));
        const typed = await overFiles(programs, home, ceiling);

        // When - the copy is checked out at its commit
        await typed.checkout(context, copy, commits[0]);

        // Then - the plugin is laid as the commit holds it
        expect(readFileSync(join(copy, 'plugins/lint.yaml'), 'utf8')).toBe(
            first['plugins/lint.yaml'],
        );
    });
});
