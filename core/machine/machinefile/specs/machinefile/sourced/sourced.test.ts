import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { baked, compose, declared } from '../../../composition.ts';
import type { Library } from '../../../composition.ts';
import { explained, listing, plan } from '../../../contract/documents.ts';
import { unreadable } from '../../../contract/modes.ts';
import { greeting, machineOf, projectOf, shownDigest, words } from '../__setup__/proofs.ts';

const encoder = new TextEncoder();

// value: a Library of the proofs over the files it holds by their names, which a proof changes as `sources update`
// moves a shared source to another commit, and every name it was asked.
function libraryOf(held: Map<string, string>, asked: string[] = []): Library {
    return async (_context, name) => {
        asked.push(name);
        const raw = held.get(name);
        return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
    };
}

// value: a shared source `@studio` whose `dev` extends its `base`, beside a Machinefile of the owner's that extends it.
function studio(): Map<string, string> {
    return new Map([
        [
            '@studio/dev',
            "kind: machinefile\nsummary: 'Dev.'\nextends: '@studio/base'\ngreeting: hello\n",
        ],
        ['@studio/base', "kind: machinefile\nsummary: 'Base.'\ngreeting: hi\nwords: [base]\n"],
        ['@studio/sly', "kind: machinefile\nsummary: 'Sly.'\nextends: Machinefile\n"],
        ['@studio/mid', "kind: machinefile\nsummary: 'Mid.'\nextends: base\n"],
        ['base', "kind: machinefile\nsummary: 'Mine.'\nwords: [mine]\n"],
    ]);
}

async function digestOf(dev: Machine, ...file: readonly string[]): Promise<string> {
    const [, said] = await dev.command('machinefile', 'plan', '--on', dev.name(), ...file);
    return strict(said, plan).digest;
}

describe('sourced', () => {
    afterEach(settled);

    // invariant: the calls that read a Machinefile read a Library name from the Library, a shared source at the commit
    // its record holds, as `images build` does: a machine follows `@<source>/<name>`, its plan, apply and explain read
    // it and what it extends there, and a file of the project extends a Library name (plan amendment 187, MF-2b).
    test('a machine follows a Machinefile of a shared source by its Library name, and plan, apply, explain and list read it from the Library', async () => {
        // Given - a project whose Machinefile extends `@studio/base`, and a Library that holds `@studio/dev` and its base
        const project = await projectOf({ Machinefile: "extends: '@studio/base'\nwords: [a]\n" });
        const library = libraryOf(studio());
        const part = compose(project.files, [greeting, words], undefined, library);
        const [dev, lab] = [machineOf('dev', part), machineOf('lab', part)];

        // When - dev follows `@studio/dev`, plans, applies the plan shown, explains and lists; lab plans the project's file
        const [followed] = await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const [, shown] = await dev.command('machinefile', 'plan', '--on', 'dev');
        const read = strict(shown, plan);
        const [applied] = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            read.digest,
            '--yes',
        );
        const [, told] = await dev.command('machinefile', 'explain', '--on', 'dev');
        const [, listed] = await dev.command('machinefile', 'list', '--on', 'dev');
        const [, own] = await lab.command('machinefile', 'plan', '--on', 'lab', 'Machinefile');

        // Then - each call read the shared file and its base from the Library, said where each value comes from
        expect([followed, applied, read.file, read.steps]).toStrictEqual([
            0,
            0,
            '@studio/dev',
            [
                { key: 'greeting', does: 'say hello to dev', run: 'say hello' },
                { key: 'words', does: 'say base', run: 'say base' },
            ],
        ]);
        expect(dev.ran).toStrictEqual(['say hello', 'say base']);
        expect(strict(told, explained).values).toStrictEqual([
            { key: 'greeting', value: 'hello', from: '@studio/dev' },
            { key: 'words', value: ['base'], from: '@studio/base' },
        ]);
        expect(
            strict(listed, listing).files.map((one) => [one.file, one.source, one.matches]),
        ).toStrictEqual([['@studio/dev', '@studio', false]]);
        expect(strict(own, plan).steps).toStrictEqual([
            { key: 'greeting', does: 'say hi to lab', run: 'say hi' },
            { key: 'words', does: 'say a', run: 'say a' },
        ]);
    });

    // invariant: a shared source moved by `sources update` under a machine that follows one of its files moves what
    // the plan reads, so the plan shown before has another digest and an apply of it runs nothing; only the plan of the
    // source as it is now runs (plan amendment 187: a source update changes the plan's digest).
    test('a shared source that moves under a followed machine changes its plan digest, and the plan shown before it runs nothing', async () => {
        // Given - dev following `@studio/dev`, and the digest of its plan at the source's first commit
        const project = await projectOf();
        const held = studio();
        const dev = machineOf(
            'dev',
            compose(project.files, [greeting, words], undefined, libraryOf(held)),
        );
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const before = await digestOf(dev);

        // When - the source moves to a commit whose base says another word, and the plan shown before is applied
        held.set('@studio/base', "kind: machinefile\nsummary: 'Base.'\nwords: [there]\n");
        const after = await digestOf(dev);
        const stale = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            before,
            '--yes',
        );
        const ranStale = [...dev.ran];
        const [fresh] = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            after,
            '--yes',
        );

        // Then - the digest moved, the stale plan was refused with nothing run, and the plan of now ran
        expect([
            before === after,
            stale[0],
            stale[2].startsWith('machinefile.plan-changed'),
            ranStale,
        ]).toStrictEqual([false, 2, true, []]);
        expect([fresh, dev.ran]).toStrictEqual([0, ['say hello', 'say there']]);
    });

    // invariant: the digest sums the commit each shared source of the chain was read at, so a plan shown at one commit
    // never runs at another, even when the files read are alike; a chain that reads no shared source sums none.
    test('a shared source that moves to a commit of the same files changes the plan digest, and an apply of the old one runs nothing', async () => {
        // Given - dev following `@studio/dev` read at commit one, and the digest of its plan there
        const project = await projectOf({ Machinefile: 'words: [a]\n' });
        const held = studio();
        const pin = { commit: 'a'.repeat(40) };
        const library: Library = async (_context, name) => {
            const raw = held.get(name);
            return await Promise.resolve([
                encoder.encode(raw ?? ''),
                raw !== undefined,
                pin.commit,
            ] as const);
        };
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined, library));
        const lab = machineOf('lab', compose(project.files, [greeting, words], undefined, library));
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const [before, own] = [await digestOf(dev), await digestOf(lab, 'Machinefile')];

        // When - the source moves to commit two holding the same files, and the plan shown at one is applied
        pin.commit = 'b'.repeat(40);
        const [after, ownAfter] = [await digestOf(dev), await digestOf(lab, 'Machinefile')];
        const stale = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            before,
            '--yes',
        );

        // Then - the digest moved with the commit alone, the old plan ran nothing, and a project plan kept its digest
        expect([before === after, stale[0], stale[2].split(':')[0], dev.ran]).toStrictEqual([
            false,
            2,
            'machinefile.plan-changed',
            [],
        ]);
        expect(own).toBe(ownAfter);
    });

    // invariant: the digest of an update sums the commit of each shared source its chain read, as a plan's does, so an
    // update shown at one commit never runs at another.
    test('a shared source that moves to a commit of the same files changes the digest of an update, and the old one runs nothing', async () => {
        // Given - dev following `@studio/dev` read at commit one, and the digest of its update there
        const project = await projectOf();
        const held = studio();
        const pin = { commit: 'a'.repeat(40) };
        const library: Library = async (_context, name) => {
            const raw = held.get(name);
            return await Promise.resolve([
                encoder.encode(raw ?? ''),
                raw !== undefined,
                pin.commit,
            ] as const);
        };
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined, library));
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const updateOf = async (): Promise<string> =>
            shownDigest((await dev.command('machinefile', 'update', '--on', 'dev', '--yes'))[2]);
        const before = await updateOf();

        // When - the source moves to commit two holding the same files, and the update shown at one is run
        pin.commit = 'b'.repeat(40);
        const after = await updateOf();
        const stale = await dev.command(
            'machinefile',
            'update',
            '--on',
            'dev',
            '--seen',
            before,
            '--yes',
        );

        // Then - the digest moved with the commit alone, and the old update ran nothing
        expect([before === after, stale[0], stale[2].split(':')[0], dev.ran]).toStrictEqual([
            false,
            2,
            'machinefile.plan-changed',
            [],
        ]);
    });

    // invariant: an image of a shared source is read at the commit its record holds and says it, so a plan that reads
    // the image sums that commit as it sums a Machinefile's.
    test('an image of a shared source that moves to a commit of the same files changes the digest of a plan that reads it', async () => {
        // Given - a Library holding an image, read at commit one, and a key `vm` that plans the image it is given
        const project = await projectOf();
        const pin = { commit: 'a'.repeat(40) };
        const library: Library = async () =>
            await Promise.resolve([
                encoder.encode("kind: image\nsummary: 'Box.'\nfrom: ubuntu\n"),
                true,
                pin.commit,
            ] as const);
        const vm = defineKey({
            name: 'vm',
            wanted: wire.any(),
            plan: async () => await Promise.resolve([writes('say hi', ['say', 'hi'])]),
        });
        const dev = machineOf('dev', compose(project.files, [vm], undefined, library));
        const before = await digestOf(dev, '@studio/box');

        // When - the source moves to commit two holding the same image
        pin.commit = 'b'.repeat(40);
        const after = await digestOf(dev, '@studio/box');

        // Then - the plan's digest moved with the commit alone
        expect(before === after).toBe(false);
    });

    // invariant: a shared source the Library refuses to read, a clone whose HEAD moved among them, refuses the plan, the
    // apply and the night: nothing runs on the machine until `sources update`.
    test('a clone whose HEAD moved refuses the plan and the night, and nothing runs', async () => {
        // Given - dev following `@studio/dev` every night at 03:00, then the Library refusing the source as moved
        const project = await projectOf();
        const held = studio();
        const state = { moved: false };
        const reading = libraryOf(held);
        const library: Library = async (context, name) =>
            state.moved
                ? await Promise.reject(new Error('library.clone-moved: studio'))
                : await reading(context, name);
        const part = compose(project.files, [greeting, words], undefined, library);
        const dev = machineOf('dev', part);
        await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            '@studio/dev',
            '--nightly',
            '03:00',
        );
        const night = (part.jobs ?? []).find((job) => job.name === 'nightly');
        await night?.run(background(), dev, new Date('2026-12-01T15:00'));
        state.moved = true;

        // When - it is planned, and the next night comes
        const [planned, , said] = await dev.command('machinefile', 'plan', '--on', 'dev');
        const nightly = await night?.run(background(), dev, new Date('2026-12-02T03:30')).then(
            () => 'ran',
            () => 'refused',
        );

        // Then - the plan is refused with the Library's reason, and the night was refused with nothing run
        expect([
            planned,
            said.includes('library.clone-moved: studio'),
            nightly,
            dev.ran,
        ]).toStrictEqual([2, true, 'refused', []]);
    });

    // invariant: a file of a shared source extends names of the Library alone: a path it names would be the owner's
    // project read on a word the source wrote, so the chain is refused by that file and the project is never read.
    test('a file of a shared source that extends a path of the project is refused, and the project is not read', async () => {
        // Given - a project's Machinefile behind a door that counts its reads, and a shared file extending it by path
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const reads: string[] = [];
        const door = {
            ...project.files,
            read: async (...asked: Parameters<typeof project.files.read>) => {
                reads.push(asked[1]);
                return await project.files.read(...asked);
            },
        };
        const library = libraryOf(studio());
        const dev = machineOf('dev', compose(door, [greeting, words], undefined, library));

        // When - the shared file is planned
        const [exit, said, refused] = await dev.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            '@studio/sly',
        );

        // Then - the chain is refused by the shared file's name, the project was read for nothing, and nothing ran
        expect([exit, said, refused, reads, dev.ran]).toStrictEqual([
            2,
            '',
            'machinefile.bad-extends: @studio/sly: a file of a shared source extends names of the Library alone, and Machinefile is a path of the project',
            [],
            [],
        ]);
    });

    // invariant: a bare name a file of a shared source extends names a file of that same source, never the owner's
    // own Library: a word the source wrote reads the source alone, so the file declares the same on every Mac.
    test("a file of a shared source that extends a bare name extends that name in its own source, never the owner's", async () => {
        // Given - a shared `@studio/mid` extending `base`, in a Library holding `@studio/base` and the owner's `base`
        const project = await projectOf();
        const asked: string[] = [];
        const library = libraryOf(studio(), asked);
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined, library));

        // When - the shared file is planned
        const [exit, shown] = await dev.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            '@studio/mid',
        );

        // Then - its base is the source's, and the owner's `base` was never asked
        expect([exit, strict(shown, plan).steps]).toStrictEqual([
            0,
            [
                { key: 'greeting', does: 'say hi to dev', run: 'say hi' },
                { key: 'words', does: 'say base', run: 'say base' },
            ],
        ]);
        expect(asked).toStrictEqual(['@studio/mid', '@studio/base']);
    });

    // invariant: what a followed file declares under a key, read for the brick that owns the key, is read where the
    // file's word says: a machine that follows a shared file is handed that file's document, read from the Library.
    test('what a machine that follows a shared file declares under a key is read from the Library', async () => {
        // Given - dev following `@studio/dev`, and the read a brick that owns a key is handed
        const project = await projectOf();
        const asked: string[] = [];
        const library = libraryOf(studio(), asked);
        const part = compose(project.files, [greeting, words], undefined, library);
        const dev = machineOf('dev', part);
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const read = declared(project.files, async () => await Promise.resolve(dev), library);

        // When - dev is read under `words`, which its base gives
        const said = [...(await read(background(), 'dev', 'words'))];

        // Then - the document comes from the Library's base, read through the Library
        expect(said).toStrictEqual(['@studio/dev', '["base"]', true]);
        expect(asked).toContain('@studio/base');
    });

    // invariant: the calls read any path of the project the door gives, while an image's bake reads a path below the
    // folder `machines/` alone (`imaging`), refused before the project is read.
    test('a bake reads a path of the project below machines/ alone, where a plan reads any path the door gives', async () => {
        // Given - a project whose root holds a Machinefile, and a build that opens dev
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const keys = [greeting, words];
        const dev = machineOf('dev', compose(project.files, keys, undefined));
        const open = async (): Promise<Machine> => await Promise.resolve(dev);
        const bake = baked({
            keys,
            library: undefined,
            open,
            project: project.files,
            root: undefined,
        });

        // When - the file at the root is planned, then baked
        const [planned] = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
        let refused = '';
        try {
            await bake(background(), 'dev', 'Machinefile');
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - the plan read it, the bake refused it unread, and nothing ran
        expect([planned, refused.startsWith(unreadable.code), dev.ran]).toStrictEqual([
            0,
            true,
            [],
        ]);
    });

    // invariant: with no Library handed, a Library name is a file nobody gives, never a path of the project.
    test('with no Library, a machine cannot follow a Library name, and the project is not read for it', async () => {
        // Given - a project that holds a file named as the Library name would be read, and no Library
        const project = await projectOf({ '@studio/dev': 'greeting: hello\n' });
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined));

        // When - dev is made to follow the Library name
        const said = await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');

        // Then - it is no file, and nothing ran
        expect([said, dev.ran]).toStrictEqual([[2, '', 'machinefile.no-file: @studio/dev'], []]);
    });
});
