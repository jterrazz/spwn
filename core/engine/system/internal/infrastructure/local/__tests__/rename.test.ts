import {
    closeSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { exclusive as landed, swapped as traded } from '../rename.ts';
import { loadedDoor } from './__setup__/door.ts';
import { settled as kit, onGuest } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const { door, state } = loadedDoor(temporaryFolder);
const { constants, renameat } = door;
const exclusive = (at: number, from: string, to: string): ReturnType<typeof landed> =>
    landed(door, at, from, to);
const swapped = (at: number, one: string, other: string): ReturnType<typeof traded> =>
    traded(door, at, one, other);

let root = '';
let dir = -1;

function lay(name: string, data: string): void {
    writeFileSync(join(root, 'held', name), data);
}

function holds(name: string): string {
    const at = join(root, 'held', name);
    return existsSync(at) ? readFileSync(at, 'utf8') : '<absent>';
}

function ground(): void {
    root = mkdtempSync(join(tmpdir(), 'door-rename-'));
    mkdirSync(join(root, 'held'));
    dir = openSync(join(root, 'held'), constants.O_RDONLY + constants.O_DIRECTORY);
}

function plain(held: number, from: string, to: string): ReturnType<typeof exclusive> {
    return renameat(held, from, to, 0);
}

function settled(): void {
    closeSync(dir);
    rmSync(root, { force: true, recursive: true });
    kit();
}

afterAll(() => {
    rmSync(state, { force: true, recursive: true });
});

onGuest('rename', () => {
    afterEach(settled);

    test('testARenameNeverReplaces', () => {
        // Given - a new file and a file of theirs, a folder made and a folder kept, under one folder held open
        ground();
        lay('new', 'new');
        lay('theirs', 'theirs');
        mkdirSync(join(root, 'held', 'made'));
        mkdirSync(join(root, 'held', 'kept'));
        lay('made/a', 'a');
        lay('kept/b', 'b');

        // Then - a file onto a file and a folder onto a folder are refused, both left as they were
        const onto = {
            file: exclusive(dir, 'new', 'theirs'),
            folder: exclusive(dir, 'made', 'kept'),
        };
        expect(onto.file).toStrictEqual({ errno: constants.EEXIST });
        expect([constants.EEXIST, constants.ENOTEMPTY]).toContain(
            'errno' in onto.folder ? onto.folder.errno : 0,
        );
        expect([holds('new'), holds('theirs'), holds('made/a'), holds('kept/b')]).toStrictEqual([
            'new',
            'theirs',
            'a',
            'b',
        ]);

        // Then - a name nothing holds is taken
        expect(exclusive(dir, 'new', 'free')).toStrictEqual({ value: undefined });
        expect([holds('free'), holds('new')]).toStrictEqual(['new', '<absent>']);
    });

    test('a rename never leaves the folder held', () => {
        // Given - a file under the folder held open, a folder beside it, and a place outside
        ground();
        lay('new', 'new');
        mkdirSync(join(root, 'held', 'folder'));
        lay('folder/inner', 'inner');
        const outside = join(root, 'out');
        const onto = ['../out', 'folder/new', outside, '..', '.', ''];
        const from = ['folder/inner', '../held/new', '..', '.'];

        // Then - each rename whose name is more than a name of that folder is refused, by every kind of rename
        const refused = [plain, exclusive, swapped].flatMap((rename) => [
            ...onto.map((name) => rename(dir, 'new', name)),
            ...from.map((name) => rename(dir, name, 'taken')),
        ]);
        expect(refused).toStrictEqual(refused.map(() => ({ errno: constants.EINVAL })));

        // Then - nothing moved, inside or out
        expect([
            holds('new'),
            holds('folder/inner'),
            holds('taken'),
            existsSync(outside),
        ]).toStrictEqual(['new', 'inner', '<absent>', false]);
    });

    test('two names of one folder trade places, and trade back', () => {
        // Given - two files under the folder held open
        ground();
        lay('one', 'one');
        lay('other', 'other');

        // Then - a swap trades what the two names hold, and a second swap puts each back
        expect(swapped(dir, 'one', 'other')).toStrictEqual({ value: undefined });
        expect([holds('one'), holds('other')]).toStrictEqual(['other', 'one']);
        expect(swapped(dir, 'one', 'other')).toStrictEqual({ value: undefined });
        expect([holds('one'), holds('other')]).toStrictEqual(['one', 'other']);
    });

    test('a swap with a name nothing holds leaves both names as they were', () => {
        // Given - two files under the folder held open
        ground();
        lay('one', 'one');
        lay('other', 'other');

        // Then - a swap with a name nothing holds is refused, both left as they were
        expect(swapped(dir, 'one', 'absent')).toStrictEqual({ errno: constants.ENOENT });
        expect([holds('one'), holds('other'), holds('absent')]).toStrictEqual([
            'one',
            'other',
            '<absent>',
        ]);
    });
});
