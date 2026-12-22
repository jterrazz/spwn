import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { ending, giving, looking, taking } from '../../../internal/domain/placing.ts';

const linux = process.platform === 'linux';
const encoder = new TextEncoder();
const value = Uint8Array.from([0, 10, 255, ...encoder.encode('made up, never real\n\n'), 0]);
const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a folder of this computer's memory that stands for a machine's, its list of mounts, and its list of swaps with none on.
function machine() {
    const at = mkdtempSync('/dev/shm/placing-');
    made.push(at);
    const swaps = join(at, 'swaps');
    writeFileSync(swaps, 'Filename Type Size Used Priority\n');
    const mounts = join(at, 'mounts');
    writeFileSync(mounts, `tmpfs ${at} tmpfs rw 0 0\n`);
    return { at, folder: join(at, 'spwn-next'), mounts, swaps };
}

// value: the very words a machine is asked, their two places alone moved to the proof's.
function run(on: ReturnType<typeof machine>, words: readonly string[], input = new Uint8Array()) {
    const moved = words.map((word) =>
        word
            .replaceAll('/dev/shm', on.at)
            .replaceAll('/proc/swaps', on.swaps)
            .replaceAll('/proc/self/mounts', on.mounts),
    );
    const ran = Bun.spawnSync(moved, { stdin: Uint8Array.from(input) });
    return [ran.exitCode, ran.stdout.toString(), ran.stderr.toString()] as const;
}

function whole(plain: Uint8Array) {
    return Uint8Array.from([...plain, ...encoder.encode(ending)]);
}

describe.skipIf(!linux)('placing', () => {
    test('a value is written whole for its user alone, replaced, then deleted with its folder', () => {
        // Given - a machine that holds nothing
        const on = machine();
        const file = join(on.folder, 'token');

        // When - it is looked at, handed a value, another, then has it taken back twice
        const looked = run(on, looking);
        const untouched = !existsSync(on.folder);
        const first = run(on, giving('token'), whole(value));
        const got = readFileSync(file);
        const modes = [on.folder, file].map((path) => statSync(path).mode % 0o1000);
        const second = run(on, giving('token'), whole(encoder.encode('two')));
        const inside = readdirSync(on.folder).map((name) => [name, readFileSync(file, 'utf8')]);
        const back = [run(on, taking('token')), run(on, taking('token'))];

        // Then - every byte came, nothing was said, and nothing is left
        const quiet = [looked, first, second, ...back].map((ran) => ran.join('|'));
        expect(quiet).toStrictEqual(Array.from({ length: 5 }, () => '0||'));
        expect([untouched, existsSync(on.folder)]).toStrictEqual([true, false]);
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
            lay(on);
            const exits = [
                run(on, looking)[0],
                run(on, giving('token'), whole(value))[0],
                run(on, taking('token'))[0],
            ];
            const files = readdirSync(on.at, { recursive: true }).map(String);
            return [exits, files.some((path) => path.endsWith('token'))];
        });

        // Then - none wrote there
        expect(seen).toStrictEqual(laid.map(() => [[74, 74, 74], false]));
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
        expect(existsSync(on.folder)).toBe(false);
    });

    test('a machine whose folder is on a disk, or mounted over by one, is handed nothing', () => {
        // Given - one with no such mount, and one whose disk came over its memory
        const none = machine();
        writeFileSync(none.mounts, '/dev/vda1 / ext4 rw 0 0\n');
        const over = machine();
        writeFileSync(
            over.mounts,
            `tmpfs ${over.at} tmpfs rw 0 0\n/dev/vda2 ${over.at} ext4 rw 0 0\n`,
        );

        // When - each is looked at, then handed a value
        const exits = [none, over].flatMap((on) => [
            run(on, looking)[0],
            run(on, giving('token'), whole(value))[0],
        ]);

        // Then - nothing was written
        expect(exits).toStrictEqual([72, 72, 72, 72]);
        expect([existsSync(none.folder), existsSync(over.folder)]).toStrictEqual([false, false]);
    });
});
