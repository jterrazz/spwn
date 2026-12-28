import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { Ground } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import type { Carried } from '../../../contract/kernel.ts';
import {
    built,
    changed,
    doors,
    foldersOfTest,
    listed,
    sha,
    system,
} from '../../../internal/infrastructure/local/__tests__/support/programs.ts';
import { loaded, opened, placed } from '../../../internal/infrastructure/local/placed.ts';
import { integration, marked } from '../files.specification.ts';

const folders = foldersOfTest();
const guests = marked ? ['real'] : [];
const user = process.getuid?.() ?? -1;

// value: the name Bun gives an addon it extracts for this user, `.bun-<uid>-<hash>.node`; Bun writes the hash in hex
// without its leading zeros, so in 1 to 16 digits.

function said(path: string, what: string): { readonly refused: string } {
    return {
        refused: `${path} ${what}: the engine works in a folder of yours alone, at mode 0700`,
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
            expect(names[0]).toMatch(
                new RegExp(`^\\.bun-${String(user)}-[0-9a-f]{1,16}\\.node$`, 'u'),
            );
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

    test.each(kernels(marked))(
        '%s: a door whose bytes are not the ones its build fixed is refused, and nothing is written',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the door with one name changed, then the door itself under another digest
                const ground = await open(kernelName, machines);
                const { bytes, digest } = await carriedBy(ground);
                const state = await ground.folder('door-load-');
                const other = changed(bytes);
                const told = [
                    await placed(ground.kernel, state, { bytes: other, digest }),
                    await placed(ground.kernel, state, { bytes, digest: sha(other) }),
                ];
                return { digest, left: await ground.list(state), other, told };
            });

            // Then - each is refused with the two sums, and the state folder holds nothing
            const { digest, left, other, told } = result.value;
            expect([told, left]).toStrictEqual([
                [
                    {
                        refused: `refused: the door this program carries is not the one its build made: its sha256 is ${sha(other)}, and the build fixed ${digest}`,
                    },
                    {
                        refused: `refused: the door this program carries is not the one its build made: its sha256 is ${digest}, and the build fixed ${sha(other)}`,
                    },
                ],
                [],
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a door is written whole, for this user alone, under a name of its own each time',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the door placed twice in one state folder
                const ground = await open(kernelName, machines);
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
                const [, second = ''] = places;
                const mode = await ground.mode(second);
                const made = await ground.read(second);
                return { digest, made, mode, places };
            });

            // Then - each name is new and unguessable, and the file is the door's bytes, readable by this user alone
            const { digest, made, mode, places } = result.value;
            expect(places.map((path) => /^door-[0-9a-f]{32}$/u.test(basename(path)))).toStrictEqual(
                [true, true],
            );
            expect(places[0]).not.toBe(places[1]);
            expect([mode, sha(made)]).toStrictEqual([0o600, digest]);
        },
    );

    test.each(kernels(marked))(
        '%s: a state folder that is not this user alone is refused, and nothing is written',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - state folders others may write in, another user's, a link, a file, none; and door folders likewise
                const ground = await open(kernelName, machines);
                const { bytes, digest } = await carriedBy(ground);
                const root = await ground.folder('door-load-');
                const at = (name: string): string => `${root}/${name}`;
                const open0 = at('open/door');
                const linkedDoor = at('linked-door/door');
                const fileDoor = at('file-door/door');
                for (const name of [
                    'state',
                    'shared',
                    'group',
                    'open',
                    'linked-door',
                    'file-door',
                ]) {
                    await ground.mkdir(at(name), 0o700);
                }
                await ground.chmod(at('shared'), 0o777);
                await ground.chmod(at('group'), 0o770);
                await ground.mkdir(at('closed'), 0o700);
                await ground.chmod(at('closed'), 0o000);
                await ground.symlink(at('state'), at('linked'));
                await ground.write(at('file'), '');
                await ground.mkdir(open0, 0o700);
                await ground.chmod(open0, 0o755);
                await ground.symlink(at('state'), linkedDoor);
                await ground.write(fileDoor, '');
                const states = [
                    'shared',
                    'group',
                    'closed',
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
                await ground.chmod(at('closed'), 0o700);
                return { left, owner, root, told };
            });

            // Then - each is refused, by a sentence that names the folder and what it is, and no door was written anywhere
            const { left, owner, root, told } = result.value;
            const at = (name: string): string => `${root}/${name}`;
            expect([told, left]).toStrictEqual([
                [
                    said('/', `is owned by user ${String(owner)}`),
                    said(at('shared'), 'is open to others, mode 0777'),
                    said(at('group'), 'is open to others, mode 0770'),
                    said(at('closed'), 'is at mode 0000'),
                    said(at('linked'), 'is a link, or no folder'),
                    said(at('file'), 'is a link, or no folder'),
                    said(at('absent'), 'cannot be opened: ENOENT'),
                    {
                        refused: `${at('open/door')} is open to others, mode 0755: the engine works in a folder of yours alone, at mode 0700: \`chmod 700 ${at('open/door')}\` makes it yours alone`,
                    },
                    said(at('linked-door/door'), 'is a link, or no folder'),
                    said(at('file-door/door'), 'is a link, or no folder'),
                ],
                [[], [], [], []],
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: the door is loaded from a file of its own, made in a folder of this user alone, and gone once loaded',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the door opened twice from one state folder
                const ground = await open(kernelName, machines);
                const state = await ground.folder('door-load-');
                const first = await opened(ground.kernel, state);
                const second = await opened(ground.kernel, state);
                const mode = await ground.mode(`${state}/door`);
                const uid = await ground.uid(`${state}/door`);
                const left = await ground.list(`${state}/door`);
                return {
                    evidence: [['door' in first, 'door' in second], [uid, mode], left],
                    user: ground.user,
                };
            });

            // Then - both are whole, the folder is this user's alone, and it holds no file
            expect(result.value.evidence).toStrictEqual([
                [true, true],
                [result.value.user, 0o700],
                [],
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a door swapped at its name after it was written is never loaded',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the door placed, then another file of the same size put at its name before it is loaded
                const ground = await open(kernelName, machines);
                const { bytes, digest } = await carriedBy(ground);
                const state = await ground.folder('door-load-');
                const where = await placed(ground.kernel, state, { bytes, digest });
                const path = 'path' in where ? where.path : '';
                await ground.remove(path);
                await ground.write(path, changed(bytes));
                const told = 'path' in where ? await loaded(ground.kernel, where) : where;
                return { left: await ground.list(`${state}/door`), path, told };
            });

            // Then - it is refused by its name, and the file at that name is gone
            const { left, path, told } = result.value;
            expect([told, left]).toStrictEqual([
                { refused: `refused: ${path} is no longer the door this program wrote` },
                [],
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a door left over a minute ago is taken away before a door is placed; a younger one, maybe being loaded, is not',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - doors written 61 s and 59 s before the door is placed, one 120 s after, and a file of another name
                const ground = await open(kernelName, machines);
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
                return { left: await ground.list(`${state}/door`), mine };
            });

            // Then - the door is placed, the 61 s door and the one from the future are gone, the 59 s door and the file left
            expect(result.value.left).toStrictEqual(
                ['door-59', result.value.mine, 'other'].toSorted(),
            );
        },
    );
});
