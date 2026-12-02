import { background } from '../../../kernel/confirmation/context.ts';
import { noFile, noFolder } from '../../system/contract/errors.ts';
import type { Files } from '../../system/contract/files.ts';
import { claimed, home } from '../host.ts';
import type { Held } from '../host.ts';

async function unused(): Promise<never> {
    return await Promise.reject(new Error('the proof did not expect this reach of the door'));
}

// value: a door to files that reaches nothing but what the proof gives it.
function door(given: Partial<Files>): Files {
    return {
        discard: unused,
        erase: unused,
        exchange: unused,
        identity: unused,
        list: unused,
        make: unused,
        move: unused,
        private: unused,
        read: unused,
        remove: unused,
        under: unused,
        unlink: unused,
        unpack: unused,
        write: unused,
        ...given,
    };
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('home', () => {
    test('a folder another program keeps in the home is claimed, and nothing is made there', async () => {
        // Given - a home whose root of state holds the leaf of this program and a folder of another's
        const asked: (readonly string[])[] = [];
        const made: string[] = [];
        const files = door({
            list: async () => await Promise.resolve(['spwn-next', 'tool']),
            make: async (_context, folder) => {
                made.push(folder);
                await Promise.resolve();
            },
            under: async (_context, _name, folders) => {
                asked.push(folders);
                return await Promise.resolve(true);
            },
        });
        const held: Held = home('/h', files);

        // When - a folder is made below it
        const refused = await failureOf(held.make(background(), 'tool/data'));

        // Then - the door was asked about the other program's folder in each root, and it refused it as claimed
        expect(refused).toBe('extension.claimed: tool/data');
        expect(refused).toContain(claimed.code);
        expect(asked).toStrictEqual([
            ['.local/state/tool', '.local/share/tool', '.config/tool', '.cache/tool'],
        ]);
        expect(made).toStrictEqual([]);
    });

    test('a folder no other program keeps is made, held and found by its clean path below the home', async () => {
        // Given - a home whose root of state is not there, and a door that lists a folder it has
        const made: string[] = [];
        const files = door({
            list: async (_context, folder) =>
                folder === 'tool'
                    ? await Promise.resolve([])
                    : await Promise.reject(noFolder.of(folder)),
            make: async (_context, folder) => {
                made.push(folder);
                await Promise.resolve();
            },
        });
        const held = home('/h', files);

        // When - a folder is made, asked for, and a path is placed below the home
        await held.make(background(), 'mine');
        const there = await held.holds(background(), 'tool');
        const absent = await held.holds(background(), 'nothing');
        const below = await held.within(background(), '/h/mine/file');
        const outside = await held.within(background(), '/elsewhere/file');
        const climbing = await held.within(background(), '/h/mine/../file');

        // Then - the folder was made, a listed one is held, and only a clean path below the home is placed
        expect(made).toStrictEqual(['mine']);
        expect([there, absent]).toStrictEqual([true, false]);
        expect(below).toStrictEqual(['mine/file', true]);
        expect(outside).toStrictEqual(['', false]);
        expect(climbing).toStrictEqual(['', false]);
    });

    test('a file is read as nothing when the door says it is not there, and a plain file is removed as it was read', async () => {
        // Given - a home whose door has one file, and notes what it is asked to remove
        const removed: string[] = [];
        const files = door({
            list: async (_context, folder) => await Promise.reject(noFolder.of(folder)),
            read: async (_context, name) =>
                name === 'a/b'
                    ? await Promise.resolve({
                          bytes: new TextEncoder().encode('kept'),
                          seen: { sum: 'abc', there: true },
                      })
                    : await Promise.reject(noFile.of(name)),
            remove: async (_context, name, seen) => {
                removed.push(`${name} ${seen.sum}`);
                await Promise.resolve();
            },
        });
        const held = home('/h', files);

        // When - a file is read by the settings door, by the plain one, and removed
        const [bytes, found] = await held.read(background(), 'a/b');
        const [none, lost] = await held.read(background(), 'a/missing');
        const plain = await held.file(background(), 'a/b');
        await held.remove(background(), 'a/b');

        // Then - the one there is found, the other is nothing, and the removal holds what was read
        expect([new TextDecoder().decode(bytes), found]).toStrictEqual(['kept', true]);
        expect([none.length, lost]).toStrictEqual([0, false]);
        expect(new TextDecoder().decode(plain)).toBe('kept');
        expect(removed).toStrictEqual(['a/b abc']);
    });
});
