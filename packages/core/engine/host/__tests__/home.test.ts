import { background } from '../../../kernel/confirmation/context.ts';
import { noFile, noFolder, respelled } from '../../system/contract/errors.ts';
import { claimed, home } from '../host.ts';
import type { Held } from '../host.ts';
import { door } from './__setup__/files.adapter.ts';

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
        const bounds: number[] = [];
        const files = door({
            list: async (_context, folder) => await Promise.reject(noFolder.of(folder)),
            read: async (_context, name, most) => {
                bounds.push(most);
                if (name === 'a/none/x') {
                    return await Promise.reject(noFolder.of(name));
                }
                return name === 'a/b'
                    ? await Promise.resolve({
                          bytes: new TextEncoder().encode('kept'),
                          mode: 0o600,
                          owner: 0,
                          seen: { sum: 'abc', there: true },
                      })
                    : await Promise.reject(noFile.of(name));
            },
            remove: async (_context, name, seen) => {
                removed.push(`${name} ${seen.sum}`);
                await Promise.resolve();
            },
        });
        const held = home('/h', files);

        // When - a file is read by the settings door, by the plain one, and removed
        const [bytes, found] = await held.read(background(), 'a/b');
        const [none, lost] = await held.read(background(), 'a/missing');
        const [nowhere, unfound] = await held.read(background(), 'a/none/x');
        const plain = await held.file(background(), 'a/b');
        await held.remove(background(), 'a/b');

        // Then - the one there is found, the others are nothing, the settings are bounded at 64 KiB and a plain file at 1 MiB
        expect([new TextDecoder().decode(bytes), found]).toStrictEqual(['kept', true]);
        expect([none.length, lost, nowhere.length, unfound]).toStrictEqual([0, false, 0, false]);
        expect(new TextDecoder().decode(plain)).toBe('kept');
        expect(removed).toStrictEqual(['a/b abc']);
        expect(bounds).toStrictEqual([65_536, 65_536, 65_536, 1_048_576, 1_048_576]);
    });

    test('a root of state the door cannot list claims every name, and nothing is made', async () => {
        // Given - a home whose root of state fails to list, and a door that makes nothing
        const files = door({
            list: async () => await Promise.reject(new Error('the door is shut')),
        });
        const held = home('/h', files);

        // When - a folder is made below it
        const refused = await failureOf(held.make(background(), 'mine'));

        // Then - it is refused as claimed, with the failure of the door behind it
        expect(refused).toContain(claimed.code);
        expect(refused).toContain('the door is shut');
    });

    test('every reach of a folder another program keeps in the home is claimed before the door is asked', async () => {
        // Given - a home whose door claims every name, and reaches nothing else
        const files = door({
            list: async () => await Promise.resolve(['spwn-next', 'tool']),
            under: async (_context, name) => await Promise.resolve(name.startsWith('tool')),
        });
        const held = home('/h', files);

        // When - each way to change or place a name in it is tried
        const erased = await failureOf(held.erase(background(), 'tool/x'));
        const made = await failureOf(held.make(background(), 'tool/x'));
        const from = await failureOf(held.move(background(), 'tool/x', 'mine'));
        const to = await failureOf(held.move(background(), 'mine', 'tool/x'));
        const kept = await failureOf(held.private(background(), 'tool/x'));
        const removed = await failureOf(held.remove(background(), 'tool/x'));
        const placed = await failureOf(held.within(background(), '/h/tool/x'));

        // Then - each is refused as claimed, and none reached the files
        expect([erased, made, from, to, kept, removed, placed]).toStrictEqual([
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
            'extension.claimed: tool/x',
        ]);
    });

    test('a folder made again under the same number is another, and one whose disk does not say when is not sure', async () => {
        // Given - one number of one disk, made at two moments, then at none the disk says
        const told: { readonly is: string; readonly sure: boolean }[] = [];

        // When - the home tells each
        for (const born of [7n, 8n, 0n]) {
            const files = door({
                identity: async () => await Promise.resolve({ born, dev: 1n, ino: 2n }),
            });
            told.push(await home('/h', files).identity(background(), '.npm'));
        }

        // Then - each is told apart, and the last is not sure
        expect(new Set(told.map(({ is }) => is)).size).toBe(3);
        expect(told.map(({ sure }) => sure)).toStrictEqual([true, true, false]);
    });

    test('a folder the disk holds under another case is told by the name it has, and one not there by none', async () => {
        // Given - a disk that answers to .npm and holds .NPM, and one that holds neither
        const other = door({
            identity: async () => await Promise.reject(respelled.because('.npm', '.NPM')),
        });
        const absent = door({
            identity: async () => await Promise.reject(noFolder.of('.npm')),
        });

        // When - the home tells each
        const told = await home('/h', other).identity(background(), '.npm');
        const none = await home('/h', absent).identity(background(), '.npm');

        // Then - neither is a folder to erase, and the name found is said of the first alone
        expect(told).toStrictEqual({ is: '', spelled: '.NPM', sure: true });
        expect(none).toStrictEqual({ is: '', sure: true });
    });
});
