import { noFolder } from '@spwn/core/engine/system';
import { planning } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { errMeanwhile, errNoFolder } from '@spwn/primitives/library';
import { readFileSync, renameSync, statSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { goneOr } from '../laying.ts';
import { swapped } from '../swapped.ts';
import {
    between,
    byRename,
    bytes,
    endedWith,
    failing,
    file,
    ground,
    inPlace,
    stands,
} from './support/cut.ts';
import {
    base,
    child,
    fileOf,
    fleetOf,
    openedFleet,
    refusedBy,
    textAt,
    told,
} from './support/fleet.ts';
import { cleared } from './support/ground.ts';
import { gitIn } from './support/laid.ts';

afterEach(cleared);

const context = background();

const failed = (why: string): FailureError =>
    new FailureError(noFolder, 'machinefiles', new Error(why));

describe('swapped', () => {
    test('it takes the name, keeps its rights, and leaves nothing beside', async () => {
        // Given - a file its group may read
        const { root, visited } = await ground();

        // When - its text is replaced
        await visited(root, async (files) => {
            await swapped(context, files, { data: bytes('is\n'), name: file, was: bytes('was\n') });
        });

        // Then - the new text is there with the same rights, and no other file
        expect(stands(root)).toStrictEqual({ kept: [], says: 'is\n' });
        expect(statSync(join(root, file)).mode.toString(8).slice(-3)).toBe('640');
    });

    test('a file that is a link is not followed', async () => {
        // Given - a link where the file was
        const { root, visited } = await ground();
        renameSync(join(root, file), join(root, 'real.yaml'));
        symlinkSync('../real.yaml', join(root, file));

        // When - its text is replaced
        const asked = visited(root, async (files) => {
            await swapped(context, files, { data: bytes('is\n'), name: file, was: bytes('was\n') });
        });

        // Then - it is refused, and what it leads to is as it was
        await expect(asked).rejects.toThrow('link');
        expect(readFileSync(join(root, 'real.yaml'), 'utf8')).toBe('was\n');
    });

    test('a disk that cannot trade two names refuses, and nothing stays', async () => {
        // Given - a door whose trade fails
        const { root, visited } = await ground();

        // When - the text is replaced
        const asked = visited(root, async (files) => {
            const unable = new Proxy(files, {
                get: (target, key) => {
                    if (key === 'exchange') {
                        return async () => await Promise.reject(new Error('ENOTSUP'));
                    }
                    const held: unknown = Reflect.get(target, key);
                    return typeof held === 'function' ? (held.bind(target) as unknown) : held;
                },
            });
            await swapped(context, unable, {
                data: bytes('is\n'),
                name: file,
                was: bytes('was\n'),
            });
        });

        // Then - the file is as it was, alone
        await expect(asked).rejects.toThrow('cannot trade two names');
        expect(stands(root)).toStrictEqual({ kept: [], says: 'was\n' });
    });

    test.each(
        (
            [
                ['in place', inPlace],
                ['by rename', byRename],
            ] as const
        ).flatMap(([how, save]) => [1, 2, 3, 4, 5].map((step) => [how, step, save] as const)),
    )('a save %s before step %i is never lost', async (_how, step, save) => {
        // Given - somebody who saves the file just before that step
        const { root, visited } = await ground();
        const theirs = new Map([
            [
                step,
                () => {
                    save(root, 'theirs\n');
                },
            ],
        ]);

        // When - the text is replaced
        const asked = visited(root, async (files) => {
            await swapped(context, between(files, theirs), {
                data: bytes('is\n'),
                name: file,
                was: bytes('was\n'),
            });
        });

        // Then - their text is at the name, whether ours had taken it or not, and nothing of ours is left
        const ended = await Promise.allSettled([asked]);
        const why = ended.flatMap((one) =>
            one.status === 'rejected' ? [one.reason === errMeanwhile] : [],
        );
        expect(why).not.toContain(false);
        expect(stands(root)).toStrictEqual({ kept: [], says: 'theirs\n' });
    });

    test.each([
        ['read', 4],
        ['removed', 5],
    ])(
        'an old text that cannot be %s after the trade goes back to its name',
        async (_what, step) => {
            // Given - a disk that fails at that step, once the new text has the name
            const ended = await endedWith(() => new Map([[step, failing]]));

            // Then - the file is as it was, alone, and the change is to be made again
            expect(ended).toMatchObject({ kept: [], says: 'was\n', why: errMeanwhile });
        },
    );

    test('a Machinefile is shown with the file each part comes from, its parents read', async () => {
        // Given - the folder opened in the program as it ships
        const { fleet, open, root } = await openedFleet();

        // When - the file that lists nothing itself is shown
        const shown = await told(fleet, 'machinefile.show', { machinefile: '@fleet/keep' });
        await fleet.forget();

        // Then - what it inherits is said with the file that lists it
        expect(open).toMatchObject({ files: 3, name: 'fleet' });
        expect(shown).toMatchObject({
            extends: ['@fleet/shared'],
            image: { from: '@fleet/keep', name: '@spwn/macos' },
            packs: [
                {
                    from: '@fleet/shared',
                    name: '@fleet/tools',
                    plugins: [{ name: '@spwn/git', source: 'spwn' }],
                    source: 'fleet',
                },
            ],
            others: [],
            path: join(root, 'machinefiles/keep.yaml'),
            plugins: [{ from: '@fleet/shared', name: '@spwn/node', source: 'spwn' }],
            protected: { from: '@fleet/keep', value: true },
            refused: [],
            scopes: { from: '@fleet/keep', names: ['machines:use'] },
            size: { cpus: 2, from: '@fleet/keep', memory: '4G' },
            writable: true,
        });
    }, 20_000);

    test('a change writes the lines meant in the one file, and git sees no other', async () => {
        // Given - the folder opened in the program as it ships
        const { fleet, root } = await openedFleet();

        // When - the pack is foretold, then changed
        const change = { name: '@fleet/tools', add: ['@spwn/bun'] };
        const foretold = await told(fleet, 'library.change', change, planning(background()));
        const before = gitIn(root, 'status', '--porcelain');
        const wrote = await told(fleet, 'library.change', change);
        const after = gitIn(root, 'status', '--porcelain');
        await fleet.forget();

        // Then - the plan wrote nothing and named both files, and the change is its one line
        expect(foretold).toStrictEqual({
            steps: [
                "Add line 7:     - '@spwn/bun'",
                'Machinefiles it touches: @fleet/keep, @fleet/shared',
                'Machines that follow one, none changed until you apply: none',
            ],
            writes: [join(root, 'packs/tools.yaml')],
        });
        expect(wrote).toMatchObject({
            files: ['@fleet/keep', '@fleet/shared'],
            lines: [{ is: "    - '@spwn/bun'", line: 7 }],
            machines: [],
        });
        expect([before, after]).toStrictEqual(['', 'M packs/tools.yaml']);
        expect(textAt(root, 'packs/tools.yaml')).toBe(`${base}    - '@spwn/bun'\n`);
    }, 20_000);

    test('a size its owner refuses leaves the file byte for byte', async () => {
        // Given - the folder opened in the program as it ships
        const { fleet, root } = await openedFleet();

        // When - a disk no Mac takes is asked, then a memory it can have
        const refused = await told(fleet, 'library.change', { name: '@fleet/keep', disk: '64G' });
        const kept = textAt(root, 'machinefiles/keep.yaml');
        const wrote = await told(fleet, 'library.change', { name: '@fleet/keep', memory: '8G' });
        await fleet.forget();

        // Then - the first wrote nothing, the second the one value, its comment kept
        expect([refused, kept]).toStrictEqual(['library.value-refused', child]);
        expect(wrote).toMatchObject({ changed: true, machines: [] });
        expect(textAt(root, 'machinefiles/keep.yaml')).toBe(child.replace('4G', '8G'));
    }, 20_000);

    test('a change of parent never moves what the machine may ask, or its protection, either way', async () => {
        // Given - a parent that gives both, one that gives neither, and a file of each
        const { fleet, root } = await fleetOf({
            'machinefiles/boss.yaml': fileOf(
                "image: '@spwn/ubuntu-24.04'\nspwn: { scopes: ['machines:manage'] }\nprotected: true\n",
            ),
            'machinefiles/plain.yaml': fileOf("image: '@spwn/ubuntu-24.04'\n"),
            'machinefiles/safe.yaml': fileOf("extends: '@fleet/boss'\n"),
            'machinefiles/web.yaml': fileOf("extends: '@fleet/plain'\n"),
        });

        // When - each takes the other parent
        const said = [
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/boss',
                name: '@fleet/web',
            }),
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/plain',
                name: '@fleet/safe',
            }),
        ];
        await fleet.forget();

        // Then - both are refused with the two files named, and neither is written
        const both: unknown = expect.stringMatching(
            /@fleet\/boss.*@fleet\/plain|@fleet\/plain.*@fleet\/boss/u,
        );
        expect(said).toMatchObject([
            { code: 'library.value-refused', says: both },
            { code: 'library.value-refused', says: both },
        ]);
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(fileOf("extends: '@fleet/plain'\n"));
        expect(textAt(root, 'machinefiles/safe.yaml')).toBe(fileOf("extends: '@fleet/boss'\n"));
    }, 20_000);

    test('a folder is gone by the word of the system alone', () => {
        // Given - a folder that fails in a word of the system, or in another
        const shut = failed('EIO');

        // Then - one that is not there is said gone, and another cause is kept
        expect(goneOr(failed('ENOENT'))).toBe(errNoFolder);
        expect(goneOr(failed('ENOTDIR'))).toBe(errNoFolder);
        expect(goneOr(shut)).toBe(shut);
    });
});
