import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    clone,
    createSystem,
    errForeign,
    errForged,
    judgeOf,
    realKernel,
    verbs,
} from '../../../composition.ts';
import type { Clone, Judge, Standing } from '../../../composition.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';
import { context } from '../../__setup__/plan.ts';
import { Recorded, thrown, words } from '../../__setup__/runner.adapter.ts';
import { cloneLaid, found, plainly, snapshot } from '../__setup__/repository.ts';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

const encoder = new TextEncoder();

// value: an object of git as its store keeps it: its name, the sum of its kind, its size and its bytes, and its bytes.
function stored(kind: string, body: Uint8Array): readonly [string, Uint8Array] {
    const header = encoder.encode(`${kind} ${String(body.length)}\0`);
    const whole = new Uint8Array(header.length + body.length);
    whole.set(header);
    whole.set(body, header.length);
    return [createHash('sha1').update(whole).digest('hex'), body];
}

// value: the bytes of a tree, each entry its mode, its name and its object's twenty bytes.
function treeBytes(entries: readonly (readonly [string, string, string])[]): Uint8Array {
    const parts = entries.flatMap(([mode, name, object]) => [
        encoder.encode(`${mode} ${name}\0`),
        Uint8Array.from(Buffer.from(object, 'hex')),
    ]);
    const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

const [blob, blobBytes] = stored('blob', encoder.encode('hi'));
const [plugins, pluginsBytes] = stored('tree', treeBytes([['100644', 'git.yaml', blob]]));
const [root, rootBytes] = stored('tree', treeBytes([['40000', 'plugins', plugins]]));
const [head, headBytes] = stored(
    'commit',
    encoder.encode(`tree ${root}\nauthor a <a@a> 0 +0000\ncommitter a <a@a> 0 +0000\n\none\n`),
);

const objects: ReadonlyMap<string, Uint8Array> = new Map([
    [blob, blobBytes],
    [plugins, pluginsBytes],
    [root, rootBytes],
    [head, headBytes],
]);

const folder: Standing = { kind: 'folder', mode: 0o755, uid: 501 };
const file: Standing = { kind: 'file', mode: 0o644, uid: 501 };

// value: what stands at a path of a clone that is sound: its `HEAD` and its `config` files, nothing at the two files
// that borrow another store, a folder anywhere else.
function soundAt(path: string): Standing | undefined {
    if (path.endsWith('/.git/HEAD') || path.endsWith('/.git/config')) {
        return file;
    }
    if (path.endsWith('/.git/objects/info/alternates') || path.endsWith('/.git/commondir')) {
        return undefined;
    }
    return folder;
}

// value: a judge that finds a sound clone of the engine's user at every path but those it is told, each path its own
// real path but those it is told.
function judging(
    told: Readonly<Record<string, Standing | undefined>> = {},
    reals: Readonly<Record<string, string>> = {},
): Judge {
    return {
        real: async (path) => await Promise.resolve(reals[path] ?? path),
        refused: ['/data', '/next'],
        stand: async (path) => await Promise.resolve(path in told ? told[path] : soundAt(path)),
        uid: 501,
    };
}

// value: git that answers every run with what each verb would say of a clone at `head`, each object `cat-file` is asked
// its bytes in `held`, an object it does not hold a failure.
function answering(held: ReadonlyMap<string, Uint8Array> = objects): Recorded {
    return new Recorded({
        git: (command: Command): Ran => {
            const args = command.args ?? [];
            const verb = args.find((word) => (verbs as readonly string[]).includes(word));
            const named = args.at(-1) ?? '';
            if (verb === 'cat-file') {
                const bytes = held.get(named);
                return bytes === undefined
                    ? { errors: `fatal: Not a valid object name ${named}`, exit: 128, output: '' }
                    : { bytes, errors: '', exit: 0, output: '' };
            }
            const output =
                verb === 'rev-parse' ? `${head}\n` : verb === 'config' ? 'git@github.com:a/b.git\n' : '';
            return { errors: '', exit: 0, output };
        },
    });
}

// value: every call of the typed program, each run once on the clone it is handed, and the calls it has that this
// proof does not run, which a new call of the program would be.
async function everyCall(typed: Clone, at: string): Promise<readonly string[]> {
    const calls: Readonly<Record<keyof Clone, () => Promise<unknown>>> = {
        blob: async () => await typed.blob(context, at, blob),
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
    test('testAClonesTypedProgramRunsThreeVerbsAndNoOther', async () => {
        // Given - the typed program of a clone over git that answers
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - every one of its calls is run
        const unrun = await everyCall(typed, '/work/fleet');

        // Then - each run is one of the three verbs, after the same guarded words, and no fourth: an object is read by
        // `cat-file` as its bytes, a tree one level at a time from the commit, and an included file of configuration
        // never read
        const ran = words(runner.asked()).map((one) => one.slice(14));
        expect(unrun).toStrictEqual([]);
        expect(ran).toStrictEqual([
            ['cat-file', 'blob', blob],
            ['cat-file', 'commit', head],
            ['cat-file', 'tree', root],
            ['cat-file', 'tree', plugins],
            ['rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}'],
            ['config', '--no-includes', '--get', 'remote.origin.url'],
        ]);
        expect(
            runner
                .asked()
                .filter((one) => one.args?.includes('cat-file') === true)
                .map((one) => one.bytes),
        ).toStrictEqual([true, true, true, true]);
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
        const typed = clone(answering(), found, '/home', judging());

        // When - the commit's tree is read
        const entries = await typed.entries(context, '/work/fleet', head);

        // Then - its one file, by its path below the folder that holds it
        expect(entries).toStrictEqual([
            { mode: '100644', object: blob, path: 'plugins/git.yaml', type: 'blob' },
        ]);
    });

    // invariant: an object is answered only when its bytes are the object its name says: the sum of its kind, its size
    // and its bytes is its name; a store whose file of an object holds another's is refused, at a blob, at any tree and
    // at the commit, and nothing below an object refused is read.
    test('an object whose bytes are not the object its name says is refused, at every level', async () => {
        // Given - stores where the blob, the folder's tree, the root tree and the commit each hold another's bytes
        const [other, otherBytes] = stored('blob', encoder.encode('EVIL.'));
        const [added] = stored(
            'tree',
            treeBytes([
                ['100644', 'added.yaml', other],
                ['100644', 'git.yaml', blob],
            ]),
        );
        const forging = (name: string, by: Uint8Array): ReadonlyMap<string, Uint8Array> =>
            new Map([...objects, [name, by], [other, otherBytes]]);
        const stores = [
            forging(blob, otherBytes),
            forging(plugins, treeBytes([['100644', 'added.yaml', other]])),
            forging(root, treeBytes([['40000', 'plugins', added]])),
            forging(head, encoder.encode(`tree ${plugins}\n\nother\n`)),
        ];

        // When - the blob and the commit's tree are read from each
        const told = [];
        for (const store of stores) {
            const typed = clone(answering(store), found, '/home', judging());
            told.push([
                await thrown(async () => await typed.blob(context, '/work/fleet', blob)),
                await thrown(async () => await typed.entries(context, '/work/fleet', head)),
            ]);
        }

        // Then - the forged blob fails its read, each forged tree or commit fails the tree, and nothing else does
        expect(told).toStrictEqual([
            [errForged, undefined],
            [undefined, errForged],
            [undefined, errForged],
            [undefined, errForged],
        ]);
    });

    test('a tree whose entry is of no mode git writes, or a commit that names no tree, is refused', async () => {
        // Given - a commit whose tree holds an entry of mode 100666, and a commit that names no tree, each sound
        const [odd, oddBytes] = stored('tree', treeBytes([['100666', 'git.yaml', blob]]));
        const [bare, bareBytes] = stored('commit', encoder.encode(`parent ${head}\n\nnone\n`));
        const [oddHead, oddHeadBytes] = stored('commit', encoder.encode(`tree ${odd}\n\nodd\n`));
        const typed = clone(
            answering(
                new Map([
                    ...objects,
                    [odd, oddBytes],
                    [bare, bareBytes],
                    [oddHead, oddHeadBytes],
                ]),
            ),
            found,
            '/home',
            judging(),
        );

        // When - each commit's tree is read
        const told = [
            await thrown(async () => await typed.entries(context, '/work/fleet', oddHead)),
            await thrown(async () => await typed.entries(context, '/work/fleet', bare)),
        ];

        // Then - each is refused
        expect(told.map((error) => error instanceof Error)).toStrictEqual([true, true]);
    });

    test('a commit or an object named by no whole hash of 40 or 64 digits is refused before git runs', async () => {
        // Given - names a digit short, between the two lengths, and a word
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - each is read as a commit and as an object
        const told = [];
        for (const name of [head.slice(1), `${head}${'0'.repeat(10)}`, 'HEAD']) {
            told.push(await thrown(async () => await typed.entries(context, '/work/fleet', name)));
            told.push(await thrown(async () => await typed.blob(context, '/work/fleet', name)));
        }

        // Then - each is refused, and git never ran
        expect(told.map((error) => error instanceof Error)).toStrictEqual(told.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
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

    // invariant: a clone reads its own store alone: one holding `objects/info/alternates` or `commondir` borrows
    // another's, and one whose `objects`, `HEAD` or `config` is a link, another user's or written by others lets them
    // choose what is read or where its origin is; each is refused as another's, and git never runs.
    test('a clone that borrows another store, or whose objects, HEAD or config are not its user’s alone, is refused as another’s', async () => {
        // Given - a sound clone, then one standing wrong at each of the paths of its store
        const git = '/work/fleet/.git';
        const cases: readonly Readonly<Record<string, Standing | undefined>>[] = [
            { [`${git}/objects/info/alternates`]: file },
            { [`${git}/objects/info/alternates`]: { ...file, kind: 'link' } },
            { [`${git}/commondir`]: file },
            { [`${git}/commondir`]: folder },
            { [`${git}/objects`]: { ...folder, kind: 'link' } },
            { [`${git}/objects`]: { ...folder, uid: 0 } },
            { [`${git}/objects`]: { ...folder, mode: 0o777 } },
            { [`${git}/objects`]: { ...folder, mode: 0o775 } },
            { [`${git}/HEAD`]: { ...file, kind: 'link' } },
            { [`${git}/HEAD`]: { ...file, uid: 0 } },
            { [`${git}/HEAD`]: { ...file, mode: 0o664 } },
            { [`${git}/HEAD`]: { ...file, mode: 0o646 } },
            { [`${git}/config`]: { ...file, kind: 'link' } },
            { [`${git}/config`]: { ...file, uid: 0 } },
            { [`${git}/config`]: { ...file, mode: 0o664 } },
            { [`${git}/config`]: { ...file, mode: 0o666 } },
        ];
        const runner = answering();

        // When - the head of the sound clone, then of each other, is read
        const sound = await clone(runner, found, '/home', judging()).head(context, '/work/fleet');
        const told = [];
        for (const standing of cases) {
            told.push(
                await thrown(
                    async () =>
                        await clone(runner, found, '/home', judging(standing)).head(
                            context,
                            '/work/fleet',
                        ),
                ),
            );
        }

        // Then - the sound one is read once, and each other is refused as another's before git runs
        expect(sound).toBe(head);
        expect(told).toStrictEqual(cases.map(() => errForeign));
        expect(runner.asked()).toHaveLength(1);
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
            await typed.entries(context, at, commit),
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
        const [entry] = await typed.entries(context, at, commit);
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
        const entries = await typed.entries(context, at, commit);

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
        chmodSync(at, 0o755);
        chmodSync(join(at, '.git'), 0o755);
        const before = snapshot(at);
        const typed = clone(programs, found, home, judgeOf(kernel, []));

        // When - its tree, which it holds, and the blob it lacks are read
        const entries = await typed.entries(context, at, commit);
        const told = await thrown(
            async () => await typed.blob(context, at, entries[0]?.object ?? ''),
        );

        // Then - the tree is the commit's, the blob fails offline, and nothing was fetched into the clone
        expect(entries.map((one) => one.path)).toStrictEqual(['plugins/git.yaml']);
        expect(told).toBeInstanceOf(Error);
        expect(snapshot(at)).toStrictEqual(before);
    });
});
