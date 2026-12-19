import { sources } from '@spwn/core/engine/engine';
import { judgeOf, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { chmodSync, existsSync, linkSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { program } from '../program.ts';
import type { Beside } from '../program.ts';
import { cleared, short } from './__setup__/ground.ts';
import { laidOut, lay } from './__setup__/laid.ts';

const context = background();
const decoder = new TextDecoder();

// value: what a file outside every source holds, which no read of the Library may ever say.
const secret = "kind: plugin\nsummary: 'the secret outside'\n";

afterEach(cleared);

// value: the end of a process this proof never asks for: the real kernel is handed it, and nothing here ends one.
function ended(code: number): never {
    throw new Error(`the proof asked to end with ${String(code)}`);
}

// value: one call of the Library asked through the program, as the command line asks it: whether it was refused, and
// everything it said, its answer or its refusal down to the first cause.
async function asked(
    beside: Beside,
    name: string,
    input: Readonly<Record<string, string>>,
): Promise<{ readonly refused: boolean; readonly said: string }> {
    const handler = beside.calls.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`the program composes no ${name}`);
    }
    try {
        return {
            refused: false,
            said: JSON.stringify(await handler.invoke(context, JSON.stringify(input))),
        };
    } catch (error) {
        const said: string[] = [];
        for (let at: unknown = error; at instanceof Error; at = at.cause) {
            said.push(at.message);
        }
        return { refused: true, said: said.join(' <- ') };
    }
}

function outside(): string {
    const at = join(short(), 'secret.yaml');
    writeFileSync(at, secret);
    return at;
}

function gitIn(folder: string, ...args: readonly string[]): string {
    const ran = Bun.spawnSync(['git', '-C', folder, ...args], {
        env: {
            GIT_AUTHOR_DATE: '2026-12-03T09:00:00Z',
            GIT_AUTHOR_EMAIL: 'proof@spwn.invalid',
            GIT_AUTHOR_NAME: 'proof',
            GIT_COMMITTER_DATE: '2026-12-03T09:00:00Z',
            GIT_COMMITTER_EMAIL: 'proof@spwn.invalid',
            GIT_COMMITTER_NAME: 'proof',
            GIT_CONFIG_NOSYSTEM: '1',
            HOME: folder,
            PATH: dirname(Bun.which('git') ?? '/usr/bin/git'),
        },
    });
    if (ran.exitCode !== 0) {
        throw new Error(`git ${args.join(' ')}: ${ran.stderr.toString()}`);
    }
    return ran.stdout.toString().trim();
}

describe('shelved', () => {
    // invariant: a link inside a source is refused, never read: a file of the owner's folder, or of a folder he names,
    // that is a link to a file outside, or a second name of one, is said as a fault, and what it points at is never read.
    test.each([
        ['a link', symlinkSync],
        ['a second name', linkSync],
    ] as const)(
        'testALinkInsideASourceIsRefusedAndWhatItPointsAtIsNeverRead: %s',
        async (_how, make) => {
            // Given - the owner's folder and a folder he names, each holding a plugin and the file outside under that form
            const secretAt = outside();
            const { grounds } = await laidOut();
            const named = join(short(), 'named');
            for (const root of [grounds.project, named]) {
                lay(join(root, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
                make(secretAt, join(root, 'plugins/stolen.yaml'));
            }
            const beside = program(grounds).beside({ shelf: inProcess() });

            // When - each read of the Library is asked
            const told = [
                await asked(beside, 'library.validate', {}),
                await asked(beside, 'library.validate', { name: named }),
                await asked(beside, 'library.show', { name: 'stolen' }),
                await asked(beside, 'library.list', {}),
            ];

            // Then - no read says the secret, each validate refuses the source, and the file outside is as it was
            expect(told.map((one) => one.said.includes('secret outside'))).toStrictEqual([
                false,
                false,
                false,
                false,
            ]);
            expect([told[0]?.refused, told[1]?.refused]).toStrictEqual([true, true]);
            expect(readFileSync(secretAt, 'utf8')).toBe(secret);
        },
    );

    // invariant: a Machinefile of the Library is the one file of its entry under `machinefiles/`, read by its name: a
    // bare name is the owner's own, and a name the Library does not hold, or holds as another kind, is no Machinefile.
    test('testAMachinefileOfTheLibraryIsReadByItsName', async () => {
        // Given - a project whose Library holds a Machinefile `dev` and a plugin `lint`
        const { grounds } = await laidOut();
        lay(
            join(grounds.project, 'machinefiles/dev.yaml'),
            "kind: machinefile\nsummary: 'Mine.'\nplugins: [git]\n",
        );
        lay(join(grounds.project, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each name is read as a Machinefile
        const [raw, found] = await beside.library(context, 'dev');
        const others = [
            await beside.library(context, 'lint'),
            await beside.library(context, 'none'),
        ];

        // Then - dev is the owner's file, and the plugin and the name it does not hold are none
        expect([found, decoder.decode(raw).includes('plugins: [git]')]).toStrictEqual([true, true]);
        expect(others.map(([, held]) => held)).toStrictEqual([false, false]);
    });

    // invariant: a file of the owner is never written over: `library new` on a path that holds a file, a link or a
    // second name of a file outside is refused, and both are left byte for byte.
    test('testAFileOfYoursIsNeverWrittenOver', async () => {
        // Given - a project whose packs hold a file, a link to a file outside and a second name of it
        const secretAt = outside();
        const { grounds } = await laidOut();
        lay(join(grounds.project, 'packs/web.yaml'), 'kind: pack\n');
        symlinkSync(secretAt, join(grounds.project, 'packs/linked.yaml'));
        linkSync(secretAt, join(grounds.project, 'packs/named.yaml'));
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - a new pack is asked at each, then at a name that holds nothing
        const held = [];
        for (const name of ['web', 'linked', 'named']) {
            const told = await asked(beside, 'library.new', { kind: 'pack', name });
            held.push(told.refused);
        }
        const fresh = await asked(beside, 'library.new', { kind: 'pack', name: 'fresh' });

        // Then - each is refused, both files read as they were, and the fresh one is made
        expect(held).toStrictEqual([true, true, true]);
        expect(readFileSync(join(grounds.project, 'packs/web.yaml'), 'utf8')).toBe('kind: pack\n');
        expect(readFileSync(secretAt, 'utf8')).toBe(secret);
        expect(fresh).toStrictEqual({ refused: false, said: fresh.said });
    });

    // invariant: a copy, laid as git lays one under the folder of the copies, is read through the door like any
    // source: a link it holds, to a file outside, as a commit of a hostile repository checks one out, is refused and
    // what it points at is never read, by every call that reads the source and by the tree read.
    test('testALinkInsideAGitCopyIsRefusedAndWhatItPointsAtIsNeverRead', async () => {
        // Given - a copy of `acme` at the commit the record follows, whose plugin `stolen` is a link to a file outside
        const secretAt = outside();
        const { grounds } = await laidOut();
        const copy = join(grounds.data, 'sources/acme');
        lay(join(copy, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        symlinkSync(secretAt, join(copy, 'plugins/stolen.yaml'));
        gitIn(copy, 'init', '-q');
        gitIn(copy, 'add', '-A');
        gitIn(copy, 'commit', '-q', '-m', 'laid');
        const shelf = inProcess();
        await sources(shelf).follow(context, {
            address: 'https://github.com/acme/tools.git',
            commit: gitIn(copy, 'rev-parse', 'HEAD'),
            name: 'acme',
        });
        const beside = program(grounds).beside({ shelf });

        // When - each call that reads the source is asked, then the tree of the linked plugin is read
        const told = [
            await asked(beside, 'library.show', { name: '@acme/stolen' }),
            await asked(beside, 'library.list', { source: 'acme' }),
            await asked(beside, 'library.validate', { name: '@acme/lint' }),
        ];
        const [raw, found] = await beside.plugin(context, '@acme/stolen');

        // Then - none says the secret, the link is never shown, the tree read hands nothing, and the file is as it was
        expect(told.map((one) => one.said.includes('secret outside'))).toStrictEqual([
            false,
            false,
            false,
        ]);
        expect(told[0]?.refused).toBe(true);
        expect([found, decoder.decode(raw)]).toStrictEqual([false, '']);
        expect(readFileSync(secretAt, 'utf8')).toBe(secret);
    });

    // invariant: a clone the owner keeps is followed by its path through the program, kept by the engine's record, read
    // at the commit it was added at whatever its work tree holds, and refused once its HEAD moved until `sources update`
    // takes the new one; a program handed no judge follows no clone.
    test('a clone the owner keeps is followed by its path, read at its commit, and its moved HEAD refuses every read until sources update', async () => {
        // Given - a clone with a plugin, its origin over ssh, and the program judging clones by the real kernel
        const { grounds } = await laidOut();
        const clone = join(short(), 'fleet');
        lay(join(clone, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        lay(join(clone, 'machinefiles/dev.yaml'), "kind: machinefile\nsummary: 'Dev.'\n");
        gitIn(clone, 'init', '-q');
        gitIn(clone, 'add', '-A');
        gitIn(clone, 'commit', '-q', '-m', 'one');
        const first = gitIn(clone, 'rev-parse', 'HEAD');
        gitIn(clone, 'remote', 'add', 'origin', 'git@github.com:acme/fleet.git');
        ownedAlone(clone);
        const shelf = inProcess();
        const judged = judgeOf(realKernel(ended), []);
        const beside = program({ ...grounds, judged }).beside({ shelf });
        const unjudged = program(grounds).beside({ shelf: inProcess() });

        // When - it is added, read, edited, read, moved by a commit, read, updated and read
        const added = await asked(beside, 'sources.add', { name: 'fleet', clone });
        const [kept] = await sources(shelf).get(context, 'fleet');
        const read = await beside.library(context, '@fleet/dev');
        const pinned = read[2];
        lay(join(clone, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Edited.'\n");
        const edited = await asked(beside, 'library.show', { name: '@fleet/lint' });
        gitIn(clone, 'commit', '-q', '-am', 'two');
        const moved = await asked(beside, 'library.show', { name: '@fleet/lint' });
        await asked(beside, 'sources.update', { name: 'fleet' });
        const updated = await asked(beside, 'library.show', { name: '@fleet/lint' });
        const refused = await asked(unjudged, 'sources.add', { name: 'fleet', clone });

        // Then - the record names the clone, the read is the commit's, refused once moved, and the new one after
        expect([added.refused, kept?.clone, kept?.address, pinned]).toStrictEqual([
            false,
            clone,
            'git@github.com:acme/fleet.git',
            first,
        ]);
        expect([
            edited.said.includes('Lint.'),
            moved.refused && moved.said.startsWith('library.clone-moved'),
            updated.said.includes('Edited.'),
            refused.refused,
        ]).toStrictEqual([true, true, true, true]);
    });

    // invariant: `sources update` of a clone whose recorded commit is gone, after a rebase and a prune, answers every
    // file of the new commit as changed and moves the record, never a failure that stays.
    test('a clone whose recorded commit was rewritten and pruned updates to its new HEAD, every file said changed', async () => {
        // Given - a clone followed at its first commit, then that commit amended and the old one pruned away
        const { grounds } = await laidOut();
        const clone = laidClone(join(short(), 'fleet'));
        const beside = program({ ...grounds, judged: judgeOf(realKernel(ended), []) }).beside({
            shelf: inProcess(),
        });
        await asked(beside, 'sources.add', { name: 'fleet', clone });
        lay(join(clone, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Amended.'\n");
        gitIn(clone, 'commit', '-q', '--amend', '-am', 'one, amended');
        gitIn(clone, 'reflog', 'expire', '--expire=now', '--all');
        gitIn(clone, 'gc', '-q', '--prune=now');
        ownedAlone(clone);

        // When - it is updated, then read
        const updated = await asked(beside, 'sources.update', { name: 'fleet' });
        const read = await asked(beside, 'library.show', { name: '@fleet/lint' });

        // Then - the update says both files changed, and the new commit is read
        expect([
            updated.refused,
            updated.said.includes('"changed":["machinefiles/dev.yaml","plugins/lint.yaml"]'),
            read.said.includes('Amended.'),
        ]).toStrictEqual([false, true, true]);
    });

    // invariant: no clone is followed under the data of either channel of the program, whose copies are checked out
    // and cleaned there, by its own path or by a path that reaches it through a link.
    test("a clone under either channel's data, or reached there through a link, is refused", async () => {
        // Given - grounds naming both channels' data, a clone under the other's, one under its own through a link
        const { grounds, above } = await laidOut();
        const other = join(above, 'home', '.local/share/spwn');
        const theirs = laidClone(join(other, 'sources', 'fleet'));
        laidClone(join(grounds.data, 'kept', 'fleet'));
        const alias = join(short(), 'alias');
        symlinkSync(grounds.data, alias);
        const beside = program({
            ...grounds,
            channels: [grounds.data, other],
            judged: judgeOf(realKernel(ended), []),
        }).beside({ shelf: inProcess() });

        // When - each is added
        const told = [
            await asked(beside, 'sources.add', { name: 'theirs', clone: theirs }),
            await asked(beside, 'sources.add', {
                name: 'aliased',
                clone: join(alias, 'kept', 'fleet'),
            }),
        ];

        // Then - each is refused, and neither is followed
        const { said } = await asked(beside, 'sources.list', {});
        expect([told.map((one) => one.refused), said]).toStrictEqual([
            [true, true],
            '{"sources":[]}',
        ]);
    });

    // invariant: a plugin written as its own folder (ADR-028, E1') is read alike from a source of the owner and from the
    // store the program carries: its manifest is `plugins/<name>/plugin.yaml`, and a file it takes is read below that
    // folder by the path its manifest names, `files/`, `scripts/` or `bin/`.
    test('a plugin written as its own folder is read from a source and from the store alike, its manifest and its files', async () => {
        // Given - a project whose plugin `shell` is a folder, and a carried store whose plugin `tool` is one too
        const encoder = new TextEncoder();
        const { grounds } = await laidOut(
            new Map([
                ['plugins/tool/plugin.yaml', encoder.encode("kind: plugin\nsummary: 'Tool.'\n")],
                ['plugins/tool/scripts/install.sh', encoder.encode('echo tool\n')],
            ]),
        );
        lay(
            join(grounds.project, 'plugins/shell/plugin.yaml'),
            "kind: plugin\nsummary: 'Shell.'\n",
        );
        lay(join(grounds.project, 'plugins/shell/files/zshrc.zsh'), 'export A=1\n');
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each manifest is read by its name, then a file of each
        const [mine, mineFound] = await beside.plugin(context, 'shell');
        const [shipped, shippedFound] = await beside.plugin(context, '@spwn/tool');
        const files = [
            await beside.file(context, 'shell', 'files/zshrc.zsh'),
            await beside.file(context, '@spwn/tool', 'scripts/install.sh'),
        ];

        // Then - both manifests are found as written, and each file is its bytes
        expect([
            mineFound,
            decoder.decode(mine),
            shippedFound,
            decoder.decode(shipped),
        ]).toStrictEqual([
            true,
            "kind: plugin\nsummary: 'Shell.'\n",
            true,
            "kind: plugin\nsummary: 'Tool.'\n",
        ]);
        expect(
            files.map((one) => (one === undefined ? undefined : decoder.decode(one))),
        ).toStrictEqual(['export A=1\n', 'echo tool\n']);
    });
});

// value: a clone of the proof's own at a path, its origin over ssh, one commit of a plugin and a Machinefile, its
// folder and its .git written by its user alone.
function laidClone(clone: string): string {
    lay(join(clone, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
    lay(join(clone, 'machinefiles/dev.yaml'), "kind: machinefile\nsummary: 'Dev.'\n");
    gitIn(clone, 'init', '-q');
    gitIn(clone, 'add', '-A');
    gitIn(clone, 'commit', '-q', '-m', 'one');
    gitIn(clone, 'remote', 'add', 'origin', 'git@github.com:acme/fleet.git');
    ownedAlone(clone);
    return clone;
}

// value: a clone's folder, its .git, its objects, its refs, its HEAD, its config and its packed refs made its user's to
// write alone, whatever the mask of the computer that laid them.
function ownedAlone(clone: string): void {
    const git = join(clone, '.git');
    for (const folder of [
        clone,
        git,
        join(git, 'objects'),
        join(git, 'refs'),
        join(git, 'refs', 'heads'),
    ]) {
        chmodSync(folder, 0o755);
    }
    for (const file of [join(git, 'HEAD'), join(git, 'config'), join(git, 'packed-refs')]) {
        if (existsSync(file)) {
            chmodSync(file, 0o644);
        }
    }
}
