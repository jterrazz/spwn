import { guest, guestMarker } from '@spwn/emulate/shim';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { Carried } from '../../../../contract/kernel.ts';
import { loaded, opened, placed } from '../placed.ts';
import { kernels, settled as kit } from './__setup__/kernels.ts';
import type { Ground } from './__setup__/kernels.ts';
import { built, changed, doors, Folders, listed, sha, system } from './__setup__/programs.ts';

const folders = new Folders();

function settled(): void {
    folders.end();
    kit();
}
const guests = guest(guestMarker) ? ['real'] : [];
const user = process.getuid?.() ?? -1;

// value: the name Bun gives an addon it extracts for this user, `.bun-<uid>-<hash>.node`; Bun writes the hash in hex
// without its leading zeros, so in 1 to 16 digits.
const extractedName = new RegExp(`^\\.bun-${String(user)}-[0-9a-f]{1,16}\\.node$`, 'u');

function said(path: string, what: string): { readonly refused: string } {
    return {
        refused: `refused: the door is loaded from a folder of this user's alone, and ${path} is ${what}`,
    };
}

async function carriedBy(ground: Ground): Promise<Carried> {
    const told = await ground.kernel.boot.carried();
    if ('errno' in told) {
        throw new Error('the door this program carries cannot be read');
    }
    return told.value;
}

describe('placed', () => {
    afterEach(settled);

    test.each(guests)(
        '%s: a compiled program carries the door of its system alone, and writes nothing in its temporary folder',
        () => {
            // Given - a program that goes through the door, compiled into one file, run with no environment but TMPDIR
            folders.ground();
            const { built: exit, program } = folders.compiled('program');
            const told = folders.ran(program);

            // Then - it was built from the one door of this system, it lists and is refused, and left no file anywhere
            expect([exit, doors(`${program}.json`)]).toStrictEqual([0, [`${system}.door`]]);
            expect(told).toStrictEqual([listed, '', 0]);
            expect([
                readdirSync(folders.at('temporary')),
                readdirSync(folders.at('state/door')),
            ]).toStrictEqual([[], []]);
        },
        30_000,
    );

    test.each(guests)(
        '%s: a door planted where Bun would put an embedded addon is never loaded',
        () => {
            // Given - the name Bun gives the door, learned from a program that lets Bun load it, then a file planted there
            folders.ground();
            const extracted = folders.compiled('extracted');
            const { program } = folders.compiled('program');
            const bun = Bun.spawnSync([extracted.program], {
                env: { TMPDIR: folders.at('temporary') },
            });
            const names = readdirSync(folders.at('temporary'));
            const name = join(folders.at('temporary'), names[0] ?? 'none');
            const bytes = changed(readFileSync(`${built}.door`));
            writeFileSync(name, bytes);
            const told = folders.ran(program);
            const left = readFileSync(name);

            // Then - Bun did put the door there under one name, the program loaded its own, and the planted file is as it was
            expect([bun.stdout.toString(), names.length]).toStrictEqual(['loaded by Bun\n', 1]);
            expect(names[0]).toMatch(extractedName);
            expect(told).toStrictEqual([listed, '', 0]);
            expect([readdirSync(folders.at('temporary')), sha(left)]).toStrictEqual([
                names,
                sha(bytes),
            ]);
        },
        60_000,
    );

    test.each(guests)(
        '%s: a compiled program whose embedded digest is another door than its own refuses to load it',
        () => {
            // Given - the loader and the program copied into a tree of their own, beside this door and another's sum
            const state = folders.ground();
            const bytes = readFileSync(`${built}.door`);
            const digest = readFileSync(`${built}.door.sha256`, 'utf8').trim();
            const exit = folders.another(sha(changed(bytes)));
            const told = folders.ran(folders.at('other'));

            // Then - it was built, it says both sums and stops, and nothing was written in its state folder
            expect([exit, ...told]).toStrictEqual([
                0,
                '',
                `refused: the door this program carries is not the one its build made: its sha256 is ${digest}, and the build fixed ${sha(changed(bytes))}\n`,
                1,
            ]);
            expect(readdirSync(state)).toStrictEqual([]);
        },
        30_000,
    );

    test.each(kernels())(
        '%s: a door whose bytes are not the ones its build fixed is refused, and nothing is written',
        async (_name, open) => {
            // Given - the door with one name changed, then the door itself under another digest
            const ground = await open();
            const { bytes, digest } = await carriedBy(ground);
            const state = await ground.folder('door-load-');
            const other = changed(bytes);
            const told = [
                await placed(ground.kernel, state, { bytes: other, digest }),
                await placed(ground.kernel, state, { bytes, digest: sha(other) }),
            ];

            // Then - each is refused with the two sums, and the state folder holds nothing
            expect(told).toStrictEqual([
                {
                    refused: `refused: the door this program carries is not the one its build made: its sha256 is ${sha(other)}, and the build fixed ${digest}`,
                },
                {
                    refused: `refused: the door this program carries is not the one its build made: its sha256 is ${digest}, and the build fixed ${sha(other)}`,
                },
            ]);
            const left = await ground.list(state);
            expect(left).toStrictEqual([]);
        },
    );

    test.each(kernels())(
        '%s: a door is written whole, for this user alone, under a name of its own each time',
        async (_name, open) => {
            // Given - the door placed twice in one state folder
            const ground = await open();
            const { bytes, digest } = await carriedBy(ground);
            const state = await ground.folder('door-load-');
            const twice = [
                await placed(ground.kernel, state, { bytes, digest }),
                await placed(ground.kernel, state, { bytes, digest }),
            ];
            const places: string[] = [];
            for (const where of twice) {
                if ('refused' in where) {
                    places.push(where.refused);
                } else {
                    await ground.kernel.boot.close(where.fd);
                    places.push(where.path);
                }
            }
            const [first = '', second = ''] = places;
            const mode = await ground.mode(second);
            const made = await ground.read(second);

            // Then - each name is new and unguessable, and the file is the door's bytes, readable by this user alone
            expect(places.map((path) => /^door-[0-9a-f]{32}$/u.test(basename(path)))).toStrictEqual(
                [true, true],
            );
            expect(first).not.toBe(second);
            expect([mode, sha(made)]).toStrictEqual([0o600, digest]);
        },
    );

    test.each(kernels())(
        '%s: a state folder that is not this user alone is refused, and nothing is written',
        async (_name, open) => {
            // Given - state folders others may write in, another user's, a link, a file, none; and door folders likewise
            const ground = await open();
            const { bytes, digest } = await carriedBy(ground);
            const root = await ground.folder('door-load-');
            const at = (name: string): string => `${root}/${name}`;
            const [shared, group, linked, file, absent] = [
                'shared',
                'group',
                'linked',
                'file',
                'absent',
            ].map(at);
            const open0 = at('open/door');
            const linkedDoor = at('linked-door/door');
            const fileDoor = at('file-door/door');
            for (const name of ['state', 'shared', 'group', 'open', 'linked-door', 'file-door']) {
                await ground.mkdir(at(name), 0o700);
            }
            await ground.chmod(at('shared'), 0o777);
            await ground.chmod(at('group'), 0o770);
            await ground.symlink(at('state'), at('linked'));
            await ground.write(at('file'), '');
            await ground.mkdir(open0, 0o700);
            await ground.chmod(open0, 0o755);
            await ground.symlink(at('state'), linkedDoor);
            await ground.write(fileDoor, '');
            const states = [
                'shared',
                'group',
                'linked',
                'file',
                'absent',
                'open',
                'linked-door',
                'file-door',
            ];
            const told = [];
            for (const state of ['/', ...states.map(at)]) {
                told.push(await placed(ground.kernel, state, { bytes, digest }));
            }
            const owner = await ground.uid('/');
            const left = [];
            for (const folder of [at('shared'), at('group'), at('state'), open0]) {
                left.push(await ground.list(folder));
            }

            // Then - each is refused, by a sentence that names the folder and what it is, and no door was written anywhere
            expect(told).toStrictEqual([
                said(
                    '/',
                    `owned by user ${String(owner)}, and this program runs as user ${String(ground.user)}`,
                ),
                said(shared ?? '', 'open to others, mode 0777'),
                said(group ?? '', 'open to others, mode 0770'),
                said(linked ?? '', 'a link'),
                said(file ?? '', 'no folder'),
                {
                    refused: `refused: the door is loaded from a folder of this user's alone, and ${absent ?? ''} cannot be read: ENOENT`,
                },
                said(
                    open0,
                    `open to others, mode 0755: \`chmod 700 ${open0}\` makes it this user's alone`,
                ),
                said(linkedDoor, 'a link'),
                said(fileDoor, 'no folder'),
            ]);
            expect(left).toStrictEqual([[], [], [], []]);
        },
    );

    test.each(kernels())(
        '%s: the door is loaded from a file of its own, made in a folder of this user alone, and gone once loaded',
        async (_name, open) => {
            // Given - the door opened twice from one state folder
            const ground = await open();
            const state = await ground.folder('door-load-');
            const first = await opened(ground.kernel, state);
            const second = await opened(ground.kernel, state);
            const mode = await ground.mode(`${state}/door`);
            const uid = await ground.uid(`${state}/door`);

            // Then - both are whole, the folder is this user's alone, and it holds no file
            const left = await ground.list(`${state}/door`);
            expect(['door' in first, 'door' in second]).toStrictEqual([true, true]);
            expect([uid, mode]).toStrictEqual([ground.user, 0o700]);
            expect(left).toStrictEqual([]);
        },
    );

    test.each(kernels())(
        '%s: a door swapped at its name after it was written is never loaded',
        async (_name, open) => {
            // Given - the door placed, then another file of the same size put at its name before it is loaded
            const ground = await open();
            const { bytes, digest } = await carriedBy(ground);
            const state = await ground.folder('door-load-');
            const where = await placed(ground.kernel, state, { bytes, digest });
            const path = 'path' in where ? where.path : '';
            await ground.remove(path);
            await ground.write(path, changed(bytes));
            const told = 'path' in where ? await loaded(ground.kernel, where) : where;
            const left = await ground.list(`${state}/door`);

            // Then - it is refused by its name, and the file at that name is gone
            expect(told).toStrictEqual({
                refused: `refused: ${path} is no longer the door this program wrote`,
            });
            expect(left).toStrictEqual([]);
        },
    );

    test.each(kernels())(
        '%s: a door left over a minute ago is taken away before a door is placed; a younger one, maybe being loaded, is not',
        async (_name, open) => {
            // Given - doors written 61 s and 59 s before the door is placed, one 120 s after, and a file of another name
            const ground = await open();
            const { bytes, digest } = await carriedBy(ground);
            const state = await ground.folder('door-load-');
            await ground.mkdir(`${state}/door`, 0o700);
            await ground.write(`${state}/door/other`, 'other');
            const now = await ground.plant(
                (
                    [
                        ['door-61', 61],
                        ['door-59', 59],
                        ['door-ahead', -120],
                    ] as const
                ).map(([name, age]) => ({
                    age,
                    bytes: changed(bytes),
                    path: `${state}/door/${name}`,
                })),
            );
            const where = await placed(ground.kernel, state, { bytes, digest }, now);
            const mine = 'path' in where ? basename(where.path) : where.refused;
            const left = await ground.list(`${state}/door`);

            // Then - the door is placed, the 61 s door and the one from the future are gone, the 59 s door and the file left
            expect(left).toStrictEqual(['door-59', mine, 'other'].toSorted());
        },
    );
});
