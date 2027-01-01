import type { Files } from '@spwn/core/engine/system';
import { planning } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile } from '@spwn/primitives/library';
import {
    chmodSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { swapped } from '../swapped.ts';
import { twinsBy } from '../twin.ts';
import { base, child, openedFleet, textAt, told } from './support/fleet.ts';
import { cleared, local, real, short } from './support/ground.ts';
import { gitIn } from './support/laid.ts';

afterEach(cleared);

const context = background();
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const file = 'machinefiles/dev.yaml';

// value: a folder of the owner's with one file, its rights given, and the system's own way to visit it.
async function ground() {
    const above = short();
    const root = join(above, 'fleet');
    mkdirSync(join(root, 'machinefiles'), { recursive: true });
    writeFileSync(join(root, file), 'was\n');
    for (const [at, mode] of [
        ['', 0o755],
        ['machinefiles', 0o755],
        [file, 0o640],
    ] as const) {
        chmodSync(join(root, at), mode);
    }
    mkdirSync(join(above, 'home'), { mode: 0o700 });
    const { visited } = await local(join(above, 'home'), join(above, 'home', 'state'));
    return { root, twins: twinsBy(real.programs)(root), visited };
}

// value: what stands in the folder of the file, and what the file says.
function stands(root: string) {
    const hidden = readdirSync(join(root, 'machinefiles')).filter((name) => name.startsWith('.'));
    return {
        kept: hidden.map((name) => readFileSync(join(root, 'machinefiles', name), 'utf8')),
        says: readFileSync(join(root, file), 'utf8'),
    };
}

type Save = (root: string, text: string) => void;

const inPlace: Save = (root, text) => {
    writeFileSync(join(root, file), text);
};
const byRename: Save = (root, text) => {
    const aside = join(root, 'machinefiles', 'theirs.tmp');
    writeFileSync(aside, text, { mode: 0o644 });
    renameSync(aside, join(root, file));
};

// value: the files of a folder, with somebody else's save just before the steps of those numbers.
function between(files: Files, steps: ReadonlyMap<number, () => void>): Files {
    let step = 0;
    const named = new Set(['exchange', 'read', 'remove', 'write']);
    return new Proxy(files, {
        get: (target, key) => {
            const held: unknown = Reflect.get(target, key);
            if (typeof held !== 'function') {
                return held;
            }
            return (...given: readonly unknown[]): unknown => {
                if (named.has(String(key))) {
                    step += 1;
                    steps.get(step)?.();
                }
                return Reflect.apply(held, target, given) as unknown;
            };
        },
    });
}

describe('swapped', () => {
    test('it takes the name, keeps its rights, and leaves nothing beside', async () => {
        // Given - a file its group may read
        const { root, twins, visited } = await ground();

        // When - its text is replaced
        await visited(root, async (files) => {
            await swapped(
                context,
                files,
                { data: bytes('is\n'), name: file, was: bytes('was\n') },
                twins,
            );
        });

        // Then - the new text is there with the same rights, and no other file
        expect(stands(root)).toStrictEqual({ kept: [], says: 'is\n' });
        expect(statSync(join(root, file)).mode.toString(8).slice(-3)).toBe('640');
    });

    test('a file that is a link is not followed', async () => {
        // Given - a link where the file was
        const { root, twins, visited } = await ground();
        renameSync(join(root, file), join(root, 'real.yaml'));
        symlinkSync('../real.yaml', join(root, file));

        // When - its text is replaced
        const asked = visited(root, async (files) => {
            await swapped(
                context,
                files,
                { data: bytes('is\n'), name: file, was: bytes('was\n') },
                twins,
            );
        });

        // Then - it is refused, and what it leads to is as it was
        await expect(asked).rejects.toThrow('link');
        expect(readFileSync(join(root, 'real.yaml'), 'utf8')).toBe('was\n');
    });

    test('a disk that cannot trade two names refuses, and nothing stays', async () => {
        // Given - a door whose trade fails
        const { root, twins, visited } = await ground();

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
            await swapped(
                context,
                unable,
                {
                    data: bytes('is\n'),
                    name: file,
                    was: bytes('was\n'),
                },
                twins,
            );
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
        const { root, twins, visited } = await ground();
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
            await swapped(
                context,
                between(files, theirs),
                {
                    data: bytes('is\n'),
                    name: file,
                    was: bytes('was\n'),
                },
                twins,
            );
        });

        // Then - their text is at the name, whether ours had taken it or not, and nothing of ours is left
        const ended = await Promise.allSettled([asked]);
        const why = ended.flatMap((one) =>
            one.status === 'rejected' ? [one.reason === errMeanwhile] : [],
        );
        expect(why).not.toContain(false);
        expect(stands(root)).toStrictEqual({ kept: [], says: 'theirs\n' });
    });

    test('a second save while the first is put back leaves the last at the name, and the first beside', async () => {
        // Given - one save before the trade, and one before it is undone
        const { root, twins, visited } = await ground();
        const theirs = new Map([
            [
                3,
                () => {
                    byRename(root, 'first\n');
                },
            ],
            [
                5,
                () => {
                    byRename(root, 'second\n');
                },
            ],
        ]);

        // When - the text is replaced
        const asked = visited(root, async (files) => {
            await swapped(
                context,
                between(files, theirs),
                {
                    data: bytes('is\n'),
                    name: file,
                    was: bytes('was\n'),
                },
                twins,
            );
        });

        // Then - it is refused, and neither text is lost
        await expect(asked).rejects.toBe(errMeanwhile);
        expect(stands(root)).toStrictEqual({ kept: ['first\n'], says: 'second\n' });
    });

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
            others: [
                { from: '@fleet/keep', key: 'spwn' },
                { from: '@fleet/keep', key: 'protected' },
            ],
            path: join(root, 'machinefiles/keep.yaml'),
            plugins: [{ from: '@fleet/shared', name: '@spwn/node', source: 'spwn' }],
            refused: [],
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
});
