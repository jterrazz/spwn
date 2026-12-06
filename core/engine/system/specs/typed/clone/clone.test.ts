import {
    chmodSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { clone, createSystem, judgeOf, realKernel, verbs } from '../../../composition.ts';
import type { Clone, Judge, Standing } from '../../../composition.ts';
import type { Runner } from '../../../contract/local.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';
import { context } from '../../__setup__/plan.ts';
import { Recorded, thrown, words } from '../../__setup__/runner.adapter.ts';
import { found, plainly } from '../__setup__/repository.ts';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

const head = 'c'.repeat(40);
const folder: Standing = { kind: 'folder', mode: 0o755, uid: 501 };

// value: a judge that finds a folder of the engine's user at every path but those it is told.
function judging(told: Readonly<Record<string, Standing | undefined>> = {}): Judge {
    return {
        refused: ['/data'],
        stand: async (path) => await Promise.resolve(path in told ? told[path] : folder),
        uid: 501,
    };
}

// value: git that answers every run with what each verb would say of a clone at `head`.
function answering(): Recorded {
    return new Recorded({
        git: (command) => {
            const verb = (command.args ?? []).find((word) =>
                (verbs as readonly string[]).includes(word),
            );
            const output =
                verb === 'rev-parse'
                    ? `${head}\n`
                    : verb === 'ls-tree'
                      ? `100644 blob ${head} 2\tplugins/git.yaml\0`
                      : verb === 'cat-file'
                        ? 'hi'
                        : '';
            return { errors: '', exit: 0, output };
        },
    });
}

// value: every call of the typed program, each run once on the clone it is handed, and the calls it has that this
// proof does not run, which a new call of the program would be.
async function everyCall(typed: Clone, at: string): Promise<readonly string[]> {
    const calls: Readonly<Record<keyof Clone, () => Promise<unknown>>> = {
        blob: async () => await typed.blob(context, at, head, 2),
        dirty: async () => await typed.dirty(context, at),
        entries: async () => await typed.entries(context, at, head),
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
    test('testAClonesTypedProgramRunsFiveVerbsAndNoOther', async () => {
        // Given - the typed program of a clone over git that answers
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - every one of its calls is run
        const unrun = await everyCall(typed, '/work/fleet');

        // Then - each run is one of the five verbs, after the same guarded words, and no sixth verb ran
        const ran = words(runner.asked()).map((one) => one.slice(14));
        expect(unrun).toStrictEqual([]);
        expect(ran.map((one) => one[0])).toStrictEqual([
            'cat-file',
            'status',
            'ls-tree',
            'rev-parse',
            'config',
        ]);
        expect(ran).toStrictEqual([
            ['cat-file', 'blob', head],
            ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all'],
            ['ls-tree', '-r', '-l', '-z', '--full-tree', head],
            ['rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}'],
            ['config', '--get', 'remote.origin.url'],
        ]);
        expect(verbs).toStrictEqual(['rev-parse', 'cat-file', 'ls-tree', 'config', 'status']);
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
            `PATH=${found}`,
            'HOME=/home',
            'GIT_CEILING_DIRECTORIES=/work',
        ]);
    });

    test('testAClonePathThatIsNotOneOfTheOwnersFoldersIsRefusedBeforeGitRuns', async () => {
        // Given - paths unclean, under the program, missing, a link, another's, written by others, or with no .git
        const cases: readonly (readonly [
            string,
            Readonly<Record<string, Standing | undefined>>,
        ])[] = [
            ['fleet', {}],
            ['/work/../fleet', {}],
            ['/work/fleet/', {}],
            ['/', {}],
            ['/data/sources/fleet', {}],
            ['/data', {}],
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
        for (const [at, told] of cases) {
            const error = await thrown(
                async () => await clone(runner, found, '/home', judging(told)).head(context, at),
            );
            refused.push(error instanceof Error);
        }

        // Then - each is refused, and git never ran
        expect(refused).toStrictEqual(cases.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });
});

// value: every file below a folder, `.git` included, by its path: its kind, its mode and its bytes.
function snapshot(root: string, below = ''): Readonly<Record<string, string>> {
    const held: Record<string, string> = {};
    for (const name of readdirSync(join(root, below)).toSorted()) {
        const path = below === '' ? name : `${below}/${name}`;
        const stat = lstatSync(join(root, path));
        if (stat.isDirectory()) {
            held[path] = `folder ${stat.mode}`;
            Object.assign(held, snapshot(root, path));
        } else {
            const bytes = stat.isSymbolicLink()
                ? ''
                : readFileSync(join(root, path)).toString('hex');
            held[path] = `${stat.mode} ${String(stat.mtimeMs)} ${bytes}`;
        }
    }
    return held;
}

// value: a clone of the proof's own: one commit holding a file, and its origin.
async function laid(
    programs: Runner,
    home: string,
    at: string,
): Promise<{ readonly commit: string }> {
    mkdirSync(at, { recursive: true, mode: 0o755 });
    chmodSync(at, 0o755);
    await plainly(programs, at, home, 'init', '--quiet');
    mkdirSync(join(at, 'plugins'));
    writeFileSync(join(at, 'plugins', 'git.yaml'), 'kind: plugin\n', { mode: 0o644 });
    await plainly(programs, at, home, 'add', 'plugins/git.yaml');
    await plainly(programs, at, home, 'commit', '--quiet', '--no-verify', '-m', 'one');
    await plainly(programs, at, home, 'remote', 'add', 'origin', 'git@github.com:acme/fleet.git');
    chmodSync(join(at, '.git'), 0o755);
    return { commit: await plainly(programs, at, home, 'rev-parse', 'HEAD') };
}

onGuest('clone on the real system', () => {
    const kernel = realKernel(ending);
    const { programs } = createSystem(kernel);

    test('testACloneIsReadAtItsCommitWhateverItsWorkTreeHolds', async () => {
        // Given - a clone whose file is changed and beside which a file is added, after its commit
        const home = places.place();
        const at = join(places.place(), 'fleet');
        const { commit } = await laid(programs, home, at);
        writeFileSync(join(at, 'plugins', 'git.yaml'), 'kind: changed\n');
        writeFileSync(join(at, 'added.yaml'), 'kind: added\n');
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its head, its origin, its tree, its file and what differs are read
        const [entries, said] = [
            await typed.entries(context, at, commit),
            await typed.head(context, at),
        ];
        const [entry] = entries;
        const bytes = await typed.blob(context, at, entry?.object ?? '', entry?.size ?? 0);

        // Then - the commit's file is read as it was committed, and the two files that differ are counted
        expect(said).toBe(commit);
        const [origin, dirty] = [await typed.origin(context, at), await typed.dirty(context, at)];
        expect([origin, dirty]).toStrictEqual(['git@github.com:acme/fleet.git', 2]);
        expect(entries.map((one) => [one.mode, one.type, one.path])).toStrictEqual([
            ['100644', 'blob', 'plugins/git.yaml'],
        ]);
        expect(new TextDecoder().decode(bytes)).toBe('kind: plugin\n');
    });

    test('testACloneIsLeftByteForByteAsItWasGitDirIncluded', async () => {
        // Given - a clone with a change in its work tree, its every file read first
        const home = places.place();
        const at = join(places.place(), 'fleet');
        const { commit } = await laid(programs, home, at);
        writeFileSync(join(at, 'plugins', 'git.yaml'), 'kind: changed\n');
        const before = snapshot(at);
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - every verb is run in it
        const [entry] = await typed.entries(context, at, commit);
        await typed.blob(context, at, entry?.object ?? '', entry?.size ?? 0);
        await typed.head(context, at);
        await typed.origin(context, at);
        await typed.dirty(context, at);

        // Then - nothing of it changed, .git included, not even a time
        expect(snapshot(at)).toStrictEqual(before);
    });

    test('testALinkAndASubmoduleAreEntriesOfTheirOwnModes', async () => {
        // Given - a clone whose commit holds a link and a submodule
        const home = places.place();
        const at = join(places.place(), 'fleet');
        await laid(programs, home, at);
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
        const entries = await typed.entries(context, at, commit);

        // Then - the link and the submodule are said by their modes, for the Library to refuse
        expect(entries.map((one) => [one.mode, one.path])).toStrictEqual([
            ['160000', 'packs'],
            ['100644', 'plugins/git.yaml'],
            ['120000', 'plugins/out.yaml'],
        ]);
    });

    test('testAFolderThatIsNoCloneIsRefused', async () => {
        // Given - a missing folder, a subfolder of a repository, a bare repository, a folder under the program's own
        const home = places.place();
        const above = join(places.place(), 'fleet');
        await laid(programs, home, above);
        const bare = join(places.place(), 'bare.git');
        mkdirSync(bare);
        await plainly(programs, bare, home, 'init', '--quiet', '--bare');
        const data = places.place();
        const inside = join(data, 'sources', 'fleet');
        await laid(programs, home, inside);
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
        await laid(programs, home, at);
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
        const { commit } = await laid(programs, home, origin);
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
        chmodSync(at, 0o755);
        chmodSync(join(at, '.git'), 0o755);
        const before = snapshot(at);
        const typed = clone(programs, found, home, judgeOf(kernel, []));
        const lacked = await plainly(
            programs,
            origin,
            home,
            'rev-parse',
            `${commit}:plugins/git.yaml`,
        );

        // When - its tree, which says the size of the blobs it lacks, and one blob it lacks are read
        const told = [
            await thrown(async () => await typed.entries(context, at, commit)),
            await thrown(async () => await typed.blob(context, at, lacked, 13)),
        ];

        // Then - both fail, offline, and nothing was fetched into the clone
        expect(told.map((error) => error instanceof Error)).toStrictEqual([true, true]);
        expect(snapshot(at)).toStrictEqual(before);
    });
});
