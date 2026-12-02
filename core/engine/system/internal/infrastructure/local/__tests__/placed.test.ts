import { createHash } from 'node:crypto';
import {
    chmodSync,
    closeSync,
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    utimesSync,
    writeFileSync,
    writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Kernel } from '../../../../contract/kernel.ts';
import { realKernel } from '../kernel.ts';
import { loaded, opened, placed, written } from '../placed.ts';

const kernel = realKernel();

const system = process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64';
const built = fileURLToPath(
    new URL(`../../../../../../../.artifacts/door/${system}`, import.meta.url),
);
const bytes = readFileSync(`${built}.door`);
const digest = readFileSync(`${built}.door.sha256`, 'utf8').trim();
const user = process.getuid?.() ?? -1;

let root = '';

function at(name: string): string {
    return join(root, name);
}

// value: a folder of the test's own under the system's temporary one, holding `state`, a state folder of this user's
// alone, as the engine's is, `temporary`, the program's own temporary folder, and `held`, a folder holding one link.
function ground(): string {
    const made = mkdtempSync(join(tmpdir(), 'door-load-'));
    root = realpathSync(made);
    mkdirSync(at('state'), { mode: 0o700 });
    mkdirSync(at('temporary'));
    mkdirSync(at('held'));
    symlinkSync('absent', at('held/link'));
    return at('state');
}

function sha(given: Uint8Array): string {
    return createHash('sha256').update(given).digest('hex');
}

function said(path: string, what: string): { readonly refused: string } {
    return {
        refused: `refused: the door is loaded from a folder of this user's alone, and ${path} is ${what}`,
    };
}

// value: the door with one of its names changed by one letter: a file of the same size and owner, other bytes.
function planted(): Buffer {
    const copy = Buffer.from(bytes);
    copy.write('X', copy.indexOf('peercred') + 'peercre'.length);
    return copy;
}

function doors(metafile: string): readonly string[] {
    const meta: unknown = JSON.parse(readFileSync(metafile, 'utf8'));
    const inputs: unknown =
        typeof meta === 'object' && meta !== null ? Reflect.get(meta, 'inputs') : undefined;
    return Object.keys(typeof inputs === 'object' && inputs !== null ? inputs : {})
        .filter((input) => input.endsWith('.door'))
        .map((input) => basename(input));
}

// value: a fixture compiled into one file of the test's folder, beside the metafile of its build.
function compiled(name: string): { readonly built: null | number; readonly program: string } {
    const program = at(name);
    const entry = fileURLToPath(new URL(`__fixtures__/${name}.ts`, import.meta.url));
    const build = Bun.spawnSync([
        process.execPath,
        'build',
        '--compile',
        `--metafile=${program}.json`,
        `--outfile=${program}`,
        entry,
    ]);
    return { built: build.exitCode, program };
}

function ran(program: string): readonly [string, string, null | number] {
    const run = Bun.spawnSync([program, at('held'), at('state')], {
        env: { TMPDIR: at('temporary') },
    });
    return [run.stdout.toString(), run.stderr.toString(), run.exitCode];
}

const enospc = 28;

// value: a write that stops after ten bytes with the disk full.
function full(fd: number, given: Uint8Array): number {
    writeSync(fd, given.subarray(0, 10));
    return -enospc;
}

// value: the real kernel, but for its write, which the test hands: a number below zero is the system's refusal.
function writing(write: (fd: number, given: Uint8Array) => number): Kernel {
    return {
        ...kernel,
        boot: {
            ...kernel.boot,
            write: async (fd, given) => {
                const told = write(fd, given);
                return await Promise.resolve(told < 0 ? { errno: -told } : { value: told });
            },
        },
    };
}

// value: the instant a door is placed at, in seconds since the epoch.
const instant = 1_764_633_600;

const listed = `${process.platform}: the folder holds link; the link is refused as a link\n`;

// value: the name Bun gives an addon it extracts for this user, `.bun-<uid>-<hash>.node`; Bun writes the hash in hex
// without its leading zeros, so in 1 to 16 digits.
const extractedName = new RegExp(`^\\.bun-${String(user)}-[0-9a-f]{1,16}\\.node$`, 'u');

afterEach(() => {
    rmSync(root, { force: true, recursive: true });
});

describe('placed', () => {
    test('a compiled program carries the door of its system alone, and writes nothing in its temporary folder', () => {
        // Given - a program that goes through the door, compiled into one file, run with no environment but TMPDIR
        ground();
        const { built: exit, program } = compiled('program');
        const told = ran(program);

        // Then - it was built from the one door of this system, it lists and is refused, and left no file anywhere
        expect([exit, doors(`${program}.json`)]).toStrictEqual([0, [`${system}.door`]]);
        expect(told).toStrictEqual([listed, '', 0]);
        expect([readdirSync(at('temporary')), readdirSync(at('state/door'))]).toStrictEqual([
            [],
            [],
        ]);
    }, 30_000);

    test('a door planted where Bun would put an embedded addon is never loaded', () => {
        // Given - the name Bun gives the door, learned from a program that lets Bun load it, then a file planted there
        ground();
        const extracted = compiled('extracted');
        const { program } = compiled('program');
        const bun = Bun.spawnSync([extracted.program], { env: { TMPDIR: at('temporary') } });
        const names = readdirSync(at('temporary'));
        const name = join(at('temporary'), names[0] ?? 'none');
        writeFileSync(name, planted());
        const told = ran(program);
        const left = readFileSync(name);

        // Then - Bun did put the door there under one name, the program loaded its own, and the planted file is as it was
        expect([bun.stdout.toString(), names.length]).toStrictEqual(['loaded by Bun\n', 1]);
        expect(names[0]).toMatch(extractedName);
        expect(told).toStrictEqual([listed, '', 0]);
        expect([readdirSync(at('temporary')), sha(left)]).toStrictEqual([names, sha(planted())]);
    }, 60_000);

    test('a compiled program whose embedded digest is another door than its own refuses to load it', () => {
        // Given - the loader and the program copied into a tree of their own, beside this door and another's sum
        const state = ground();
        const local = 'core/engine/system/internal/infrastructure/local';
        for (const file of [
            'door.ts',
            'digest.ts',
            'kernel.ts',
            'listened.ts',
            'placed.ts',
            '../../../contract/kernel.ts',
            '__tests__/__fixtures__/program.ts',
        ]) {
            mkdirSync(join(at('tree'), local, file, '..'), { recursive: true });
            copyFileSync(
                fileURLToPath(new URL(`../${file}`, import.meta.url)),
                at(`tree/${local}/${file}`),
            );
        }
        mkdirSync(at('tree/.artifacts/door'), { recursive: true });
        copyFileSync(`${built}.door`, at(`tree/.artifacts/door/${system}.door`));
        writeFileSync(at(`tree/.artifacts/door/${system}.door.sha256`), `${sha(planted())}\n`);
        const program = at('other');
        const entry = at(`tree/${local}/__tests__/__fixtures__/program.ts`);
        const build = Bun.spawnSync([
            process.execPath,
            'build',
            '--compile',
            `--outfile=${program}`,
            entry,
        ]);
        const told = ran(program);

        // Then - it was built, it says both sums and stops, and nothing was written in its state folder
        expect([build.exitCode, ...told]).toStrictEqual([
            0,
            '',
            `refused: the door this program carries is not the one its build made: its sha256 is ${digest}, and the build fixed ${sha(planted())}\n`,
            1,
        ]);
        expect(readdirSync(state)).toStrictEqual([]);
    }, 30_000);

    test('a door whose bytes are not the ones its build fixed is refused, and nothing is written', async () => {
        // Given - the door with one name changed, then the door itself under another digest
        const state = ground();
        const changed = planted();
        const told = [
            await placed(kernel, state, changed, digest),
            await placed(kernel, state, bytes, sha(changed)),
        ];

        // Then - each is refused with the two sums, and the state folder holds nothing
        expect(told).toStrictEqual([
            {
                refused: `refused: the door this program carries is not the one its build made: its sha256 is ${sha(changed)}, and the build fixed ${digest}`,
            },
            {
                refused: `refused: the door this program carries is not the one its build made: its sha256 is ${digest}, and the build fixed ${sha(changed)}`,
            },
        ]);
        expect(readdirSync(state)).toStrictEqual([]);
    });

    test('a door is never written where a name is, nor through a link', async () => {
        // Given - a file, then a link to a place where nothing is, at the names a door is asked to be written at
        const state = ground();
        writeFileSync(join(state, 'kept'), 'kept');
        symlinkSync(at('elsewhere'), join(state, 'link'));
        const told = [
            await written(kernel, join(state, 'kept'), bytes),
            await written(kernel, join(state, 'link'), bytes),
        ];

        // Then - both are refused, the file is as it was, and nothing was made where the link points
        expect(told).toStrictEqual(
            ['kept', 'link'].map(
                (name) => `refused: the door could not be written at ${join(state, name)}: EEXIST`,
            ),
        );
        expect([
            readFileSync(join(state, 'kept'), 'utf8'),
            readdirSync(root).includes('elsewhere'),
        ]).toStrictEqual(['kept', false]);
    });

    test('a door is written whole, for this user alone, under a name of its own each time', async () => {
        // Given - the door placed twice in one state folder
        const state = ground();
        const twice = [
            await placed(kernel, state, bytes, digest),
            await placed(kernel, state, bytes, digest),
        ];
        const places = twice.map((where) => {
            if ('refused' in where) {
                return where.refused;
            }
            closeSync(where.fd);
            return where.path;
        });
        const [first = '', second = ''] = places;

        // Then - each name is new and unguessable, and the file is the door's bytes, readable by this user alone
        expect(places.map((path) => /^door-[0-9a-f]{32}$/u.test(basename(path)))).toStrictEqual([
            true,
            true,
        ]);
        expect(first).not.toBe(second);
        expect([statSync(second).mode % 0o1000, sha(readFileSync(second))]).toStrictEqual([
            0o600,
            digest,
        ]);
    });

    test('a door written in part is taken away', async () => {
        // Given - a write that stops after ten bytes with the disk full
        const state = ground();
        const path = join(state, 'door-part');

        // Then - it is refused with the system's word, and no part is left at its name
        expect(await written(writing(full), path, bytes)).toBe(
            `refused: the door could not be written at ${path}: ENOSPC`,
        );
        expect(readdirSync(state)).toStrictEqual([]);
    });

    test('a part written that cannot be taken away is said, never thrown', async () => {
        // Given - a write that stops after ten bytes, its folder closed to writes before it stops
        const state = ground();
        const path = join(state, 'door-part');
        const stuck = (fd: number, given: Uint8Array): number => {
            writeSync(fd, given.subarray(0, 10));
            chmodSync(state, 0o500);
            return -enospc;
        };
        const told = await written(writing(stuck), path, bytes);
        chmodSync(state, 0o700);

        // Then - the answer says both: why the door was not written, and why its part stays
        expect(told).toBe(
            `refused: the door could not be written at ${path}: ENOSPC, and the part written could not be taken away: EACCES`,
        );
    });

    test('a state folder that is not this user alone is refused, and nothing is written', async () => {
        // Given - state folders others may write in, another user's, a link, a file, none; and door folders likewise
        ground();
        const shared = at('shared');
        const group = at('group');
        const linked = at('linked');
        const file = at('file');
        const absent = at('absent');
        const open = at('open/door');
        const linkedDoor = at('linked-door/door');
        const fileDoor = at('file-door/door');
        for (const name of ['shared', 'group', 'open', 'linked-door', 'file-door']) {
            mkdirSync(at(name), { mode: 0o700 });
        }
        chmodSync(shared, 0o777);
        chmodSync(group, 0o770);
        symlinkSync(at('state'), linked);
        writeFileSync(file, '');
        mkdirSync(open, { mode: 0o700 });
        chmodSync(open, 0o755);
        symlinkSync(at('state'), linkedDoor);
        writeFileSync(fileDoor, '');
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
            told.push(await placed(kernel, state, bytes, digest));
        }
        const owner = statSync('/').uid;

        // Then - each is refused, by a sentence that names the folder and what it is
        expect(told).toStrictEqual([
            said(
                '/',
                `owned by user ${String(owner)}, and this program runs as user ${String(user)}`,
            ),
            said(shared, 'open to others, mode 0777'),
            said(group, 'open to others, mode 0770'),
            said(linked, 'a link'),
            said(file, 'no folder'),
            {
                refused: `refused: the door is loaded from a folder of this user's alone, and ${absent} cannot be read: ENOENT`,
            },
            said(
                open,
                `open to others, mode 0755: \`chmod 700 ${open}\` makes it this user's alone`,
            ),
            said(linkedDoor, 'a link'),
            said(fileDoor, 'no folder'),
        ]);

        // Then - no door was written anywhere, and the state folder the links name holds nothing
        const left = [shared, group, at('state'), open].map((folder) => readdirSync(folder));
        expect(left).toStrictEqual([[], [], [], []]);
    });

    test('the door is loaded from a file of its own, made in a folder of this user alone, and gone once loaded', async () => {
        // Given - the door opened twice from one state folder
        const state = ground();
        const first = await opened(kernel, state);
        const second = await opened(kernel, state);
        const folder = statSync(join(state, 'door'));

        // Then - both are whole, the folder is this user's alone, and it holds no file
        expect(['door' in first, 'door' in second]).toStrictEqual([true, true]);
        expect([folder.uid, folder.mode % 0o1000]).toStrictEqual([user, 0o700]);
        expect(readdirSync(join(state, 'door'))).toStrictEqual([]);
    });

    test('a door swapped at its name after it was written is never loaded', async () => {
        // Given - the door placed, then another file of the same size put at its name before it is loaded
        const state = ground();
        const where = await placed(kernel, state, bytes, digest);
        const path = 'path' in where ? where.path : '';
        rmSync(path);
        writeFileSync(path, planted());
        const told = 'path' in where ? await loaded(kernel, where) : where;

        // Then - it is refused by its name, and the file at that name is gone
        expect(told).toStrictEqual({
            refused: `refused: ${path} is no longer the door this program wrote`,
        });
        expect(readdirSync(join(state, 'door'))).toStrictEqual([]);
    });

    test('a door left over a minute ago is taken away before a door is placed; a younger one, maybe being loaded, is not', async () => {
        // Given - doors written 61 s and 59 s before the door is placed, one 120 s after, and a file of another name
        const state = ground();
        mkdirSync(join(state, 'door'), { mode: 0o700 });
        writeFileSync(join(state, 'door/other'), 'other');
        for (const [name, seconds] of [
            ['door-61', 61],
            ['door-59', 59],
            ['door-ahead', -120],
        ] as const) {
            writeFileSync(join(state, 'door', name), planted());
            utimesSync(join(state, 'door', name), instant - seconds, instant - seconds);
        }
        const where = await placed(kernel, state, bytes, digest, instant * 1000);
        const mine = 'path' in where ? basename(where.path) : where.refused;

        // Then - the door is placed, the 61 s door and the one from the future are gone, the 59 s door and the file left
        expect(readdirSync(join(state, 'door')).toSorted()).toStrictEqual(
            ['door-59', mine, 'other'].toSorted(),
        );
    });
});
