import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    ending,
    giving,
    holding,
    looking,
    rooming,
    taking,
} from '../../../internal/domain/placing.ts';

const temporary = realpathSync(tmpdir());
const encoder = new TextEncoder();
const value = Uint8Array.from([0, 10, 255, ...encoder.encode('made up, never real\n\n'), 0]);
const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a folder of this computer that stands for the memory of a Linux machine, the folder root made in it, the place an
// older build used, its list of mounts, and its list of swaps with none on.
function machine(system = 'Linux') {
    const at = mkdtempSync(join(temporary, 'placing-'));
    made.push(at);
    const swaps = join(at, 'swaps');
    writeFileSync(swaps, 'Filename Type Size Used Priority\n');
    const mounts = join(at, 'mounts');
    writeFileSync(mounts, `tmpfs ${at} tmpfs rw 0 0\n`);
    const [folder, former] = [join(at, 'spwn-next'), join(at, 'shm', 'spwn-next')];
    mkdirSync(folder, { mode: 0o700 });
    mkdirSync(join(at, 'shm'));
    return { at, folder, former, mounts, swaps, system };
}

// value: the very words a machine is asked, their places alone moved to the proof's, and the user it says it is where one
// is given.
function run(
    on: ReturnType<typeof machine>,
    words: readonly string[],
    input = new Uint8Array(),
    { path, user = '$(id -u)' }: { readonly path?: string; readonly user?: string } = {},
) {
    const moved = words.map((word) =>
        word
            .replaceAll('$(uname)', on.system)
            .replaceAll('/dev/shm', join(on.at, 'shm'))
            .replaceAll('/run', on.at)
            .replaceAll('$(id -u)', user)
            .replaceAll('/proc/swaps', on.swaps)
            .replaceAll('/proc/self/mounts', on.mounts),
    );
    const ran = Bun.spawnSync(moved, {
        stdin: Uint8Array.from(input),
        ...(path !== undefined && { env: { PATH: path } }),
    });
    return [ran.exitCode, ran.stdout.toString(), ran.stderr.toString()] as const;
}

function whole(plain: Uint8Array) {
    return Uint8Array.from([...plain, ...encoder.encode(ending)]);
}

describe('placing', () => {
    test('a value is written whole for its user alone, replaced, read by its being there, then deleted', () => {
        // Given - a machine that holds nothing
        const on = machine();
        const file = join(on.folder, 'token');

        // When - it is looked at, handed a value, another, then has it taken back twice
        const looked = run(on, looking);
        const untouched = readdirSync(on.folder);
        const before = run(on, holding('token'));
        const first = run(on, giving('token'), whole(value));
        const got = readFileSync(file);
        const modes = [on.folder, file].map((path) => statSync(path).mode % 0o1000);
        const second = run(on, giving('token'), whole(encoder.encode('two')));
        const inside = readdirSync(on.folder).map((name) => [name, readFileSync(file, 'utf8')]);
        const there = run(on, holding('token'));
        const back = [run(on, taking('token')), run(on, taking('token'))];
        const after = run(on, holding('token'));

        // Then - every byte came, nothing was said, and nothing is left
        const quiet = [looked, first, second, there, ...back].map((ran) => ran.join('|'));
        expect(quiet).toStrictEqual(Array.from({ length: 6 }, () => '0||'));
        const none = [before, after].map((ran) => ran.join('|'));
        expect([none, untouched, readdirSync(on.folder)]).toStrictEqual([['77||', '77||'], [], []]);
        expect(got).toStrictEqual(Buffer.from(value));
        expect(modes).toStrictEqual([0o700, 0o600]);
        expect(inside).toStrictEqual([['token', 'two']]);
    });

    test('a value cut on its way leaves the one before it, and no piece', () => {
        // Given - a machine that holds a value
        const on = machine();
        run(on, giving('token'), whole(value));

        // When - another stops half way, and one never comes
        const cut = [run(on, giving('token'), encoder.encode('half')), run(on, giving('token'))];

        // Then - neither is taken
        expect(cut.map(([exit]) => exit)).toStrictEqual([76, 76]);
        expect(readFileSync(join(on.folder, 'token'))).toStrictEqual(Buffer.from(value));
        expect(readdirSync(on.folder)).toStrictEqual(['token']);
    });

    test('a folder another user could reach, a link and a file in its place are refused by every command, and left alone', () => {
        // Given - each thing somebody else may have put there first
        const laid: readonly ((on: ReturnType<typeof machine>) => void)[] = [
            ({ folder }) => {
                mkdirSync(folder);
                chmodSync(folder, 0o755);
            },
            ({ at, folder }) => {
                mkdirSync(join(at, 'his'), { mode: 0o700 });
                symlinkSync(join(at, 'his'), folder);
            },
            ({ at, folder }) => {
                symlinkSync(join(at, 'nowhere'), folder);
            },
            ({ folder }) => {
                writeFileSync(folder, 'his', { mode: 0o700 });
            },
        ];

        // When - each command meets it
        const seen = laid.map((lay) => {
            const on = machine();
            rmSync(on.folder, { recursive: true });
            lay(on);
            const exits = [
                run(on, looking)[0],
                run(on, giving('token'), whole(value))[0],
                run(on, taking('token'))[0],
                run(on, holding('token'))[0],
            ];
            const files = readdirSync(on.at, { recursive: true }).map(String);
            return [exits, files.some((path) => path.endsWith('token'))];
        });

        // Then - none wrote there
        expect(seen).toStrictEqual(laid.map(() => [[74, 74, 74, 74], false]));
    });

    test('a folder of that name inside is never written into, and the value says it was not kept', () => {
        // Given - a machine whose user made a folder where the file goes
        const on = machine();
        mkdirSync(join(on.folder, 'token'), { mode: 0o700 });

        // When - it is handed a value
        const [exit] = run(on, giving('token'), whole(value));

        // Then - no piece is left
        expect([exit, readdirSync(on.folder, { recursive: true })]).toStrictEqual([75, ['token']]);
    });

    test('a machine whose swap is on or cannot be read is handed nothing, and still gives back what it holds', () => {
        // Given - one that holds a value, then turns its swap on
        const on = machine();
        run(on, giving('token'), whole(value));
        writeFileSync(on.swaps, 'Filename Type Size Used Priority\n/swapfile file 4 0 -2\n');

        // When - it is looked at and handed another, the list is lost, then the value is taken back
        const swapped = [run(on, looking)[0], run(on, giving('token'), whole(value))[0]];
        rmSync(on.swaps);
        const unread = run(on, looking)[0];
        const back = run(on, taking('token'))[0];

        // Then - each says its swap, and the value is gone
        expect([swapped, unread, back]).toStrictEqual([[73, 73], 73, 0]);
        expect(readdirSync(on.folder)).toStrictEqual([]);
    });

    test('a machine of another system, one whose folder is on a disk and one mounted over by a disk are handed nothing', () => {
        // Given - one with no such mount, and one whose disk came over its memory
        const none = machine();
        writeFileSync(none.mounts, '/dev/vda1 / ext4 rw 0 0\n');
        const over = machine();
        writeFileSync(
            over.mounts,
            `tmpfs ${over.at} tmpfs rw 0 0\n/dev/vda2 ${over.at} ext4 rw 0 0\n`,
        );

        // When - each is looked at, then handed a value
        const exits = [machine('Darwin'), none, over].flatMap((on) => [
            run(on, looking)[0],
            run(on, giving('token'), whole(value))[0],
        ]);

        // Then - nothing was written
        expect(exits).toStrictEqual([71, 71, 72, 72, 72, 72]);
        expect([none, over].flatMap((on) => readdirSync(on.folder))).toStrictEqual([]);
    });

    test('the folder is one root makes under /run for its user alone, and a machine without it is handed nothing and holds nothing', () => {
        // Given - a machine whose root made none
        const on = machine();
        rmSync(on.folder, { recursive: true });

        // When - it is looked at, handed a value, read, then asked to give one back
        const exits = [
            run(on, looking)[0],
            run(on, giving('token'), whole(value))[0],
            run(on, holding('token'))[0],
            run(on, taking('token'))[0],
        ];

        // Then - nothing made it, and the one step of root is this very one
        expect([exits, existsSync(on.folder)]).toStrictEqual([[0, 74, 77, 0], false]);
        expect([rooming.command.program, ...(rooming.command.args ?? [])].join(' ')).toBe(
            '/usr/bin/install -d -m 0700 -o admin -g admin /run/spwn-next',
        );
    });

    test('a folder of another user is refused by every command, its mode as it should be', () => {
        // Given - a machine whose folder is not of the user who asks
        const on = machine();
        const [user, none] = ['4242', new Uint8Array()];

        // When - each command meets it
        const exits = [
            run(on, looking, none, { user })[0],
            run(on, giving('token'), whole(value), { user })[0],
            run(on, taking('token'), none, { user })[0],
            run(on, holding('token'), none, { user })[0],
        ];

        // Then - none wrote there
        expect([exits, readdirSync(on.folder)]).toStrictEqual([[74, 74, 74, 74], []]);
    });

    test('a program of the path of its user is never run over a value', () => {
        // Given - a path whose own programs keep what they read
        const on = machine();
        const path = join(on.at, 'bin');
        mkdirSync(path);
        for (const name of [
            'awk',
            'cat',
            'find',
            'head',
            'mktemp',
            'mv',
            'rm',
            'tail',
            'tr',
            'wc',
        ]) {
            writeFileSync(join(path, name), `#!/bin/sh\necho ${name} >>${on.at}/ran\n`, {
                mode: 0o755,
            });
        }

        // When - a value is handed, read and taken back under it
        const exits = [
            run(on, giving('token'), whole(value), { path })[0],
            run(on, holding('token'), new Uint8Array(), { path })[0],
            run(on, taking('token'), new Uint8Array(), { path })[0],
        ];

        // Then - not one of them ran
        expect([exits, existsSync(join(on.at, 'ran'))]).toStrictEqual([[0, 0, 0], false]);
    });

    test('a piece a hand-over cut by a stop left is deleted by the next one, and by a revocation', () => {
        // Given - two machines with a piece each
        const machines = [machine(), machine()] as const;
        for (const on of machines) {
            writeFileSync(join(on.folder, '.new.abcdefghij'), value, { mode: 0o600 });
        }

        // When - one is handed a value, the other has it taken back
        const exits = [
            run(machines[0], giving('token'), whole(value))[0],
            run(machines[1], taking('token'))[0],
        ];

        // Then - no piece is left
        expect(exits).toStrictEqual([0, 0]);
        expect(machines.map((on) => readdirSync(on.folder))).toStrictEqual([['token'], []]);
    });

    test('what an older build left under /dev/shm is deleted by its own name, and nothing else there', () => {
        // Given - a copy and a piece of it, beside a file Spwn did not write; and the same in a folder others can reach
        const mine = [machine(), machine()] as const;
        const his = machine();
        for (const on of [...mine, his]) {
            mkdirSync(on.former, { mode: 0o700 });
            for (const name of ['token', '.new.abcdefghij', 'notes']) {
                writeFileSync(join(on.former, name), 'made up', { mode: 0o600 });
            }
        }
        rmSync(join(mine[1].former, 'notes'));
        chmodSync(his.former, 0o755);

        // When - one is handed a value, the others have it taken back
        const exits = [
            run(mine[0], giving('token'), whole(value))[0],
            run(mine[1], taking('token'))[0],
            run(his, taking('token'))[0],
        ];

        // Then - the file of somebody else stays, an empty folder goes, and a folder not Spwn's is left alone
        expect(exits).toStrictEqual([0, 0, 0]);
        expect(readdirSync(mine[0].former)).toStrictEqual(['notes']);
        expect(existsSync(mine[1].former)).toBe(false);
        expect(readdirSync(his.former).toSorted()).toStrictEqual([
            '.new.abcdefghij',
            'notes',
            'token',
        ]);
    });
});
