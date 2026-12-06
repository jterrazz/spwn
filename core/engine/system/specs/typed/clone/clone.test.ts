import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { clone, createSystem, errForeign, judgeOf, realKernel, verbs } from '../../../composition.ts';
import type { Clone, Standing } from '../../../composition.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';
import { context } from '../../__setup__/plan.ts';
import { thrown, words } from '../../__setup__/runner.adapter.ts';
import { cloneLaid, found, ownedAlone, plainly, snapshot } from '../__setup__/repository.ts';
import {
    answering,
    blob,
    folder,
    head,
    judging,
    objects,
    plugins,
    root,
    stored,
    treeBytes,
} from './__setup__/objects.ts';

const places = new Places(temporaryFolder);

const encoder = new TextEncoder();

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: every call of the typed program, each run once on the clone it is handed, and the calls it has that this
// proof does not run, which a new call of the program would be.
async function everyCall(typed: Clone, at: string): Promise<readonly string[]> {
    const calls: Readonly<Record<keyof Clone, () => Promise<unknown>>> = {
        blob: async () => await typed.blob(context, at, blob),
        entries: async () => await typed.entries(context, at, head, ''),
        head: async () => await typed.head(context, at),
        origin: async () => await typed.origin(context, at),
    };
    for (const call of Object.values(calls)) {
        await call();
    }
    const prototype: unknown = Object.getPrototypeOf(typed);
    const named =
        typeof prototype === 'object' && prototype !== null
            ? Object.getOwnPropertyNames(prototype)
            : [];
    return named.filter((one) => one !== 'constructor' && !(one in calls));
}

describe('clone', () => {
    test('testAClonesTypedProgramRunsThreeVerbsAndNoOther', async () => {
        // Given - the typed program of a clone over git that answers
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - every one of its calls is run
        const unrun = await everyCall(typed, '/work/fleet');

        // Then - each run is one of three verbs after the guarded words: a blob read as bytes, the commit's whole tree in
        // one run of `cat-file --batch` talked with, and the origin read from the clone's own file alone
        const ran = words(runner.asked()).map((one) => one.slice(14));
        expect(unrun).toStrictEqual([]);
        expect(ran).toStrictEqual([
            ['cat-file', 'blob', blob],
            ['cat-file', '--batch'],
            ['rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}'],
            [
                'config',
                '--local',
                '--no-includes',
                '--get-regexp',
                '^(remote\\.origin\\.url|extensions\\.worktreeconfig)$',
            ],
        ]);
        expect(
            runner
                .asked()
                .filter((one) => one.args?.includes('cat-file') === true)
                .map((one) => [one.bytes, one.talk === undefined]),
        ).toStrictEqual([
            [true, true],
            [undefined, false],
        ]);
        expect(verbs).toStrictEqual(['rev-parse', 'cat-file', 'config']);
    });

    test('testAClonesGitSpeaksNoProtocolAndReadsNoneOfTheOwnersConfiguration', async () => {
        // Given - the typed program of a clone
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - its head is read
        await typed.head(context, '/work/fleet');

        // Then - hooks, attributes, the monitor, every protocol and the locks are off, by its own .git, below its folder
        const [asked] = runner.asked();
        expect(words(runner.asked())[0]?.slice(0, 13)).toStrictEqual([
            'git',
            '-c',
            'core.hooksPath=/dev/null',
            '-c',
            'core.attributesFile=/dev/null',
            '-c',
            'core.fsmonitor=false',
            '-c',
            'protocol.allow=never',
            '--no-optional-locks',
            '--git-dir=/work/fleet/.git',
            '--work-tree=/work/fleet',
            '-C',
        ]);
        expect(asked?.env).toStrictEqual([
            'GIT_CONFIG_NOSYSTEM=1',
            'GIT_CONFIG_GLOBAL=/dev/null',
            'GIT_TERMINAL_PROMPT=0',
            'GIT_ASKPASS=/usr/bin/false',
            'SSH_ASKPASS=/usr/bin/false',
            'GIT_NO_LAZY_FETCH=1',
            'GIT_OPTIONAL_LOCKS=0',
            'GIT_NO_REPLACE_OBJECTS=1',
            `PATH=${found}`,
            'HOME=/home',
            'GIT_CEILING_DIRECTORIES=/work',
        ]);
    });

    test('a clone’s tree is the commit’s, read one level at a time, each entry by its path from the root', async () => {
        // Given - the typed program of a clone over git that holds the commit
        const asked: string[] = [];
        const runner = answering(objects, { asked });
        const typed = clone(runner, found, '/home', judging());

        // When - the commit's tree is read
        const entries = await typed.entries(context, '/work/fleet', head, '');

        // Then - its one file, by its path below the folder that holds it, every object asked in one run, in turn
        expect([entries, asked, runner.asked().length]).toStrictEqual([
            [{ mode: '100644', object: blob, path: 'plugins/git.yaml', type: 'blob' }],
            [head, root, plugins],
            1,
        ]);
    });

    // invariant: a source's folder is reached from the commit through the trees that name it alone, and only the trees
    // below it are read: a sibling folder, however large, and what it holds, a link among them, are never asked.
    test('a clone is read below its source’s folder alone, every object in one run of git', async () => {
        // Given - a commit whose root holds `plugins` and a sibling `other` holding a link, a tree and a submodule
        const [deep, deepBytes] = stored('tree', treeBytes([['100644', 'x.yaml', blob]]));
        const [other, otherBytes] = stored(
            'tree',
            treeBytes([
                ['120000', 'link', blob],
                ['40000', 'deep', deep],
                ['160000', 'module', head],
            ]),
        );
        const [wide, wideBytes] = stored(
            'tree',
            treeBytes([
                ['40000', 'other', other],
                ['40000', 'plugins', plugins],
                ['100644', 'plugins.yaml', blob],
            ]),
        );
        const [top, topBytes] = stored('commit', encoder.encode(`tree ${wide}\n\nwide\n`));
        const held = new Map([
            ...objects,
            [deep, deepBytes],
            [other, otherBytes],
            [wide, wideBytes],
            [top, topBytes],
        ]);

        // When - the commit is read below `plugins`, below a folder it does not hold, and below a file
        const read = [];
        for (const below of ['plugins', 'missing', 'plugins.yaml', 'plugins/git.yaml/x']) {
            const asked: string[] = [];
            const runner = answering(held, { asked });
            const entries = await clone(runner, found, '/home', judging()).entries(
                context,
                '/work/fleet',
                top,
                below,
            );
            read.push([entries.map((one) => one.path), asked, runner.asked().length]);
        }

        // Then - the folder's file alone, nothing for a folder it lacks, the file itself for a file, each in one run
        expect(read).toStrictEqual([
            [['plugins/git.yaml'], [top, wide, plugins], 1],
            [[], [top, wide], 1],
            [['plugins.yaml'], [top, wide], 1],
            [['plugins/git.yaml'], [top, wide, plugins], 1],
        ]);
    });

    test('a source’s folder that is no clean path below the root is refused before git runs', async () => {
        // Given - folders that climb, that hold an empty step, that start at the root or that end on a slash
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - the commit is read below each
        const told = [];
        for (const below of ['..', 'a/../b', '.', 'a//b', '/plugins', 'plugins/']) {
            told.push(await thrown(async () => await typed.entries(context, '/work/fleet', head, below)));
        }

        // Then - each is refused, and git never ran
        expect(told.map((error) => error instanceof Error)).toStrictEqual(told.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });

    // invariant: the origin is read from the clone's own configuration file alone, never one of its work tree: a clone
    // whose configuration turns on `extensions.worktreeConfig`, so that git would read `config.worktree` beside it, is
    // refused as another's.
    test('a clone whose configuration reads a file of its work tree is refused as another’s', async () => {
        // Given - clones whose configuration turns the work tree's file on, in each way git reads a true
        const on = ['true', 'yes', 'on', '1', 'TRUE', ''];
        const off = ['false', 'no', 'off', '0'];

        // When - the origin of each is read
        const told = [];
        for (const value of [...on, ...off]) {
            const config = `remote.origin.url git@github.com:a/b.git\nextensions.worktreeconfig${value === '' ? '' : ` ${value}`}\n`;
            const typed = clone(answering(objects, { config }), found, '/home', judging());
            told.push(await thrown(async () => await typed.origin(context, '/work/fleet')));
        }

        // Then - each turned on is refused as another's, and each turned off reads the origin
        expect(told).toStrictEqual([...on.map(() => errForeign), ...off.map(() => undefined)]);
    });

    test('testAClonePathThatIsNotOneOfTheOwnersFoldersIsRefusedBeforeGitRuns', async () => {
        // Given - paths unclean, under a channel's data by word or real path, missing, a link, another's, or no .git
        const cases: readonly (readonly [
            string,
            Readonly<Record<string, Standing | undefined>>,
            Readonly<Record<string, string>>?,
        ])[] = [
            ['fleet', {}],
            ['/work/../fleet', {}],
            ['/work/fleet/', {}],
            ['/', {}],
            ['/data/sources/fleet', {}],
            ['/data', {}],
            ['/next/sources/fleet', {}],
            ['/work/fleet', {}, { '/work/fleet': '/data/sources/fleet' }],
            ['/work/fleet', {}, { '/work/fleet': '/next' }],
            ['/work/fleet', {}, { '/work/fleet': '/real/data/fleet', '/data': '/real/data' }],
            ['/work/fleet', { '/work/fleet': undefined }],
            ['/work/fleet', { '/work/fleet': { ...folder, kind: 'link' } }],
            ['/work/fleet', { '/work/fleet': { ...folder, uid: 0 } }],
            ['/work/fleet', { '/work/fleet': { ...folder, mode: 0o775 } }],
            ['/work/fleet', { '/work/fleet': { ...folder, mode: 0o757 } }],
            ['/work/fleet', { '/work/fleet/.git': { ...folder, kind: 'file' } }],
            ['/work/fleet', { '/work/fleet/.git': { ...folder, kind: 'link' } }],
            ['/work/fleet', { '/work/fleet/.git': undefined }],
            ['/work/fleet', { '/work/fleet/.git': { ...folder, uid: 0 } }],
        ];
        const runner = answering();

        // When - the head of each is read
        const refused = [];
        for (const [at, told, reals] of cases) {
            const error = await thrown(
                async () =>
                    await clone(runner, found, '/home', judging(told, reals)).head(context, at),
            );
            refused.push(error instanceof Error);
        }

        // Then - each is refused, and git never ran
        expect(refused).toStrictEqual(cases.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });
});

onGuest('clone on the real system', () => {
    const kernel = realKernel(ending);
    const { programs } = createSystem(kernel);

    test('testACloneIsReadAtItsCommitWhateverItsWorkTreeHolds', async () => {
        // Given - a clone whose file is changed and beside which a file is added, after its commit
        const home = places.place();
        const at = join(places.place(), 'fleet');
        const { commit } = await cloneLaid(programs, home, at);
        writeFileSync(join(at, 'plugins', 'git.yaml'), 'kind: changed\n');
        writeFileSync(join(at, 'added.yaml'), 'kind: added\n');
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its head, its origin, its tree, its file and what differs are read
        const [entries, said] = [
            await typed.entries(context, at, commit, ''),
            await typed.head(context, at),
        ];
        const [entry] = entries;
        const bytes = await typed.blob(context, at, entry?.object ?? '');

        // Then - the commit's file is read as it was committed, and the origin is the clone's
        expect(said).toBe(commit);
        const origin = await typed.origin(context, at);
        expect(origin).toBe('git@github.com:acme/fleet.git');
        expect(entries.map((one) => [one.mode, one.type, one.path])).toStrictEqual([
            ['100644', 'blob', 'plugins/git.yaml'],
        ]);
        expect(new TextDecoder().decode(bytes)).toBe('kind: plugin\n');
    });

    test('testACloneIsLeftByteForByteAsItWasGitDirIncluded', async () => {
        // Given - a clone with a change in its work tree, its every file read first
        const home = places.place();
        const at = join(places.place(), 'fleet');
        const { commit } = await cloneLaid(programs, home, at);
        writeFileSync(join(at, 'plugins', 'git.yaml'), 'kind: changed\n');
        const before = snapshot(at);
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - every verb is run in it
        const [entry] = await typed.entries(context, at, commit, '');
        await typed.blob(context, at, entry?.object ?? '');
        await typed.head(context, at);
        await typed.origin(context, at);

        // Then - nothing of it changed, .git included, not even a time
        expect(snapshot(at)).toStrictEqual(before);
    });

    test('testALinkAndASubmoduleAreEntriesOfTheirOwnModes', async () => {
        // Given - a clone whose commit holds a link and a submodule
        const home = places.place();
        const at = join(places.place(), 'fleet');
        await cloneLaid(programs, home, at);
        symlinkSync('/etc/passwd', join(at, 'plugins', 'out.yaml'));
        await plainly(programs, at, home, 'add', 'plugins/out.yaml');
        await plainly(
            programs,
            at,
            home,
            'update-index',
            '--add',
            '--cacheinfo',
            `160000,${'d'.repeat(40)},packs`,
        );
        await plainly(programs, at, home, 'commit', '--quiet', '--no-verify', '-m', 'two');
        const commit = await plainly(programs, at, home, 'rev-parse', 'HEAD');
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its tree is listed
        const entries = await typed.entries(context, at, commit, '');

        // Then - the link and the submodule are said by their modes, for the Library to refuse
        expect(entries.map((one) => [one.mode, one.type, one.path])).toStrictEqual([
            ['160000', 'commit', 'packs'],
            ['100644', 'blob', 'plugins/git.yaml'],
            ['120000', 'blob', 'plugins/out.yaml'],
        ]);
    });

    test('testAFolderThatIsNoCloneIsRefused', async () => {
        // Given - a missing folder, a subfolder of a repository, a bare repository, a folder under the program's own
        const home = places.place();
        const above = join(places.place(), 'fleet');
        await cloneLaid(programs, home, above);
        const bare = join(places.place(), 'bare.git');
        mkdirSync(bare);
        await plainly(programs, bare, home, 'init', '--quiet', '--bare');
        const data = places.place();
        const inside = join(data, 'sources', 'fleet');
        await cloneLaid(programs, home, inside);
        const typed = clone(programs, found, home, judgeOf(kernel, [data]));

        // When - the head of each is read
        const told = await Promise.all(
            [join(places.place(), 'none'), join(above, 'plugins'), bare, inside].map(
                async (at) => await thrown(async () => await typed.head(context, at)),
            ),
        );

        // Then - each is refused
        expect(told.map((error) => error instanceof Error)).toStrictEqual([true, true, true, true]);
    });

    test('testACloneWrittenByOthersIsRefused', async () => {
        // Given - a clone its group may write
        const home = places.place();
        const at = join(places.place(), 'fleet');
        await cloneLaid(programs, home, at);
        chmodSync(at, 0o775);
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its head is read
        const told = await thrown(async () => await typed.head(context, at));

        // Then - it is refused
        expect(told).toBeInstanceOf(Error);
    });

    test('testAPartialCloneNeverFetchesTheObjectItLacks', async () => {
        // Given - a clone made with --filter=blob:none from a repository of this computer, which then lacks its blobs
        const home = places.place();
        const origin = join(places.place(), 'origin');
        const { commit } = await cloneLaid(programs, home, origin);
        await plainly(programs, origin, home, 'config', 'uploadpack.allowFilter', 'true');
        const parent = places.place();
        await plainly(
            programs,
            parent,
            home,
            'clone',
            '--quiet',
            '--no-checkout',
            '--filter=blob:none',
            `file://${origin}`,
            'fleet',
        );
        const at = join(parent, 'fleet');
        ownedAlone(at);
        const before = snapshot(at);
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its tree, which it holds, and the blob it lacks are read
        const entries = await typed.entries(context, at, commit, '');
        const told = await thrown(
            async () => await typed.blob(context, at, entries[0]?.object ?? ''),
        );

        // Then - the tree is the commit's, the blob fails offline, and nothing was fetched into the clone
        expect(entries.map((one) => one.path)).toStrictEqual(['plugins/git.yaml']);
        expect(told).toBeInstanceOf(Error);
        expect(snapshot(at)).toStrictEqual(before);
    });
});
