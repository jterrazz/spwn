import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { tools } from '../../../__tests__/library/sources.ts';
import { compose } from '../../../composition.ts';
import { errNoFile, errNoFolder } from '../../../contract/ports.ts';
import type { Folder, Folders, Git, Kept, Record } from '../../../contract/ports.ts';

// value: a record of the sources as another brick could leave it, written by no `sources add`.
class Tampered implements Record {
    readonly held: Kept[];

    constructor(held: readonly Kept[]) {
        this.held = [...held];
    }

    readonly list = async (): Promise<readonly Kept[]> => await Promise.resolve([...this.held]);

    readonly get = async (
        _context: unknown,
        name: string,
    ): Promise<readonly [Kept | undefined, boolean]> => {
        const one = this.held.find((kept) => kept.name === name);
        return await Promise.resolve([one, one !== undefined]);
    };

    readonly follow = async (_context: unknown, source: Kept): Promise<void> => {
        this.held.push(source);
        await Promise.resolve();
    };

    readonly forget = async (_context: unknown, name: string): Promise<void> => {
        this.held.splice(0, this.held.length, ...this.held.filter((kept) => kept.name !== name));
        await Promise.resolve();
    };
}

// value: a commit named by its whole hash.
const laid = 'c'.repeat(40);

// value: git that lays a folder where it is told to clone, as the real one does, and counts its runs.
function laying(): { readonly git: Git; readonly runs: () => number } {
    let runs = 0;
    const ran = async <T>(answer: T): Promise<T> => {
        runs += 1;
        return await Promise.resolve(answer);
    };
    return {
        git: {
            changed: async () => await ran([]),
            checkout: async () => {
                await ran(undefined);
            },
            clone: async (_context, _address, into) => {
                mkdirSync(into, { recursive: true });
                await ran(undefined);
            },
            fetch: async () => await ran(laid),
            head: async () => await ran(laid),
            status: async () => await ran([]),
        },
        runs: () => runs,
    };
}

// value: a project that holds nothing.
const bare: Folder = {
    create: async () => {
        await Promise.reject(new Error('permission denied'));
    },
    createEntry: async () => {
        await Promise.reject(new Error('permission denied'));
    },
    list: async (_context, folder) => {
        if (folder === '.') {
            return await Promise.resolve([]);
        }
        throw errNoFolder;
    },
    read: async () => await Promise.reject(new Error('invalid argument')),
    replace: async () => {
        await Promise.reject(new Error('permission denied'));
    },
};

// value: a door that opens a folder only where one stands.
async function standing(at: string): Promise<Folder> {
    if (!existsSync(at)) {
        throw errNoFolder;
    }
    return await Promise.reject(new Error('permission denied'));
}

// value: folders of this Mac none of which stands.
const closed: Folders = { open: standing, real: async (path) => await Promise.resolve(path) };

// value: the folder of a copy that holds one plugin, `plugins/lint.yaml`, and says each file it is asked to read.
function linted(read: string[]): Folder {
    return {
        create: async () => {
            await Promise.reject(new Error('permission denied'));
        },
        createEntry: async () => {
            await Promise.reject(new Error('permission denied'));
        },
        list: async (_context, folder) => {
            const names = new Map([
                ['.', ['plugins']],
                ['plugins', ['lint.yaml']],
            ]).get(folder);
            if (names === undefined) {
                throw errNoFolder;
            }
            return await Promise.resolve(names);
        },
        read: async (_context, name) => {
            read.push(name);
            if (name !== 'plugins/lint.yaml') {
                throw errNoFile;
            }
            return await Promise.resolve(
                new TextEncoder().encode('kind: plugin\nsummary: Lint.\n'),
            );
        },
        replace: async () => {
            await Promise.reject(new Error('permission denied'));
        },
    };
}

// value: what the calls that read a record did with it: their exits, the copies laid, what was written beside the
// folder of the copies, the record after, and how many times git ran.
async function told(held: Kept): Promise<unknown> {
    const above = mkdtempSync(join(tmpdir(), 'library-record-'));
    try {
        const at = join(above, 'sources');
        mkdirSync(at);
        const { git, runs } = laying();
        const record = new Tampered([held]);
        const program = new Program({
            calls: compose({
                copies: { at, open: standing },
                folders: closed,
                git,
                open: standing,
                project: bare,
                root: '/yours',
                shipped: new Mapped(),
                sources: record,
            }).calls,
            name: 'spwn',
        });
        const exits = [];
        for (const args of [
            ['sources', 'update'],
            ['sources', 'update', held.name],
            ['library', 'list'],
        ]) {
            const [exit] = await program.told(background(), args);
            exits.push(exit);
        }
        return {
            copies: readdirSync(at),
            exits,
            outside: readdirSync(above),
            record: record.held,
            runs: runs(),
        };
    } finally {
        rmSync(above, { force: true, recursive: true });
    }
}

describe('record', () => {
    // invariant: the record is read as anyone's: a source it holds that `sources add` would refuse, a name that climbs
    // out, an address git would run as a program, a folder outside the repository, is refused by every call that reads
    // it, before git runs, and told apart by the list of the Library; nothing is written outside the folder of the copies, and the record is left as it was.
    test('testATamperedRecordIsRefusedAndNothingIsWrittenOutside', async () => {
        // Given - three records, each holding one source `sources add` would refuse
        const records: readonly Kept[] = [
            { address: tools, commit: laid, folder: '', name: '../x' },
            { address: 'ext::sh -c touch% /tmp/x', commit: laid, folder: '', name: 'acme' },
            { address: tools, commit: laid, folder: '../../x', name: 'acme' },
            { address: tools, commit: laid, folder: 'plugins/', name: 'acme' },
        ];

        // When - each is read by the update of every source, of its own, and by the list of the Library
        const seen = [];
        for (const held of records) {
            seen.push(await told(held));
        }

        // Then - each update refused it, the list told it apart, git never ran, nothing was laid or written outside, the record is as it was
        expect(seen).toStrictEqual(
            records.map((held) => ({
                copies: [],
                exits: [1, 1, 0],
                outside: ['sources'],
                record: [held],
                runs: 0,
            })),
        );
    });

    // invariant: a record that names a folder is read as anyone's: a path that is no clean absolute one is never
    // opened. It hides none of the other folders, and can be closed by its name as any other.
    test('a record whose folder is no clean absolute path is never opened, hides no other, and can be closed', async () => {
        // Given - records of a folder by a relative path, a path that climbs, the root, and a path with a new line
        const opened: string[] = [];
        const folders: Folders = {
            open: async (path) => {
                opened.push(path);
                return await Promise.resolve(bare);
            },
            real: async (path) => await Promise.resolve(path),
        };
        const records: readonly Kept[] = ['fleet', '/work/../fleet', '/', '/work/fleet\n'].map(
            (path) => ({ name: 'acme', path }),
        );

        // When - each is read beside a sound one by the lists, by its name alone, then closed
        const exits = [];
        const left = [];
        for (const held of records) {
            const record = new Tampered([held, { name: 'lab', path: '/work/lab' }]);
            const program = new Program({
                calls: compose({
                    copies: { at: '/copies', open: standing },
                    folders,
                    git: laying().git,
                    open: standing,
                    project: bare,
                    root: '/yours',
                    shipped: new Mapped(),
                    sources: record,
                }).calls,
                name: 'spwn',
            });
            for (const args of [
                ['sources', 'list'],
                ['library', 'list'],
                ['library', 'list', '--source', 'acme'],
                ['sources', 'remove', 'acme', '--yes'],
            ]) {
                const [exit] = await program.told(background(), args);
                exits.push(exit);
            }
            left.push(record.held);
        }

        // Then - only the read of it alone is refused, the sound one is the only one opened, and the only one left
        expect(exits).toStrictEqual(records.flatMap(() => [0, 0, 1, 0]));
        expect([...new Set(opened)]).toStrictEqual(['/work/lab']);
        expect(left).toStrictEqual(records.map(() => [{ name: 'lab', path: '/work/lab' }]));
    });

    // invariant: the list and the show of the Library check the record again themselves, whatever an update did: a
    // source whose copy stands at the commit its record holds, whole and clean, is never read when the record holds
    // an address `sources add` would refuse, and none of its files is read.
    test('a tampered record is read by neither the list nor the show, even over a copy that stands', async () => {
        // Given - a copy laid at the commit its record holds, and a record of it whose address git would run as a program
        const read: string[] = [];
        const copy = linted(read);
        const { git, runs } = laying();
        const program = new Program({
            calls: compose({
                copies: {
                    at: '/copies',
                    open: async (path) =>
                        path === '/copies/acme'
                            ? await Promise.resolve(copy)
                            : await Promise.reject(errNoFolder),
                },
                folders: closed,
                git,
                open: standing,
                project: bare,
                root: '/yours',
                shipped: new Mapped(),
                sources: new Tampered([
                    { address: 'ext::sh -c touch% /tmp/x', commit: laid, folder: '', name: 'acme' },
                ]),
            }).calls,
            name: 'spwn',
        });

        // When - the Library is listed, and a file of the source shown
        const exits = [];
        for (const args of [
            ['library', 'list'],
            ['library', 'show', '@acme/lint'],
        ]) {
            const [exit] = await program.told(background(), args);
            exits.push(exit);
        }

        // Then - the list tells it apart, the show is refused, git never ran, and no file of the copy was read
        expect([exits, runs(), read]).toStrictEqual([[0, 1], 0, []]);
    });
});
