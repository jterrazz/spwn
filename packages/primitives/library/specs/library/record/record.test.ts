import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { unreached } from '../../../__tests__/library/clones.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { tools } from '../../../__tests__/library/sources.ts';
import { compose } from '../../../composition.ts';
import { errNoFile, errNoFolder } from '../../../contract/ports.ts';
import type { Clone, Folder, Git, Kept, Record } from '../../../contract/ports.ts';

// value: a record of the sources as another brick could leave it, written by no `sources add`.
class Tampered implements Record {
    readonly held: Kept[];

    constructor(held: readonly Kept[]) {
        this.held = [...held];
    }

    readonly list = async (): Promise<readonly Kept[]> => await Promise.resolve([...this.held]);

    readonly get = async (_context: unknown, name: string): Promise<readonly [Kept, boolean]> => {
        const one = this.held.find((kept) => kept.name === name);
        return await Promise.resolve(
            one === undefined
                ? [{ address: '', commit: '', folder: '', name: '' }, false]
                : [one, true],
        );
    };

    readonly follow = async (_context: unknown, source: Kept): Promise<void> => {
        this.held.push(source);
        await Promise.resolve();
    };

    readonly forget = async (): Promise<void> => {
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
};

// value: a door that opens a folder only where one stands.
async function standing(at: string): Promise<Folder> {
    if (!existsSync(at)) {
        throw errNoFolder;
    }
    return await Promise.reject(new Error('permission denied'));
}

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
                clone: unreached,
                copies: { at, open: standing },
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
    // it, before git runs; nothing is written outside the folder of the copies, and the record is left as it was.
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

        // Then - every call refused it, git never ran, nothing was laid or written outside, the record is as it was
        expect(seen).toStrictEqual(
            records.map((held) => ({
                copies: [],
                exits: [1, 1, 1],
                outside: ['sources'],
                record: [held],
                runs: 0,
            })),
        );
    });

    // invariant: a record that names a clone the owner keeps is read as anyone's: a clone that is no clean absolute path
    // is refused by every call that reads it, and git never runs in it.
    test('a record whose clone is no clean absolute path is refused, and git never runs in it', async () => {
        // Given - records of a clone by a relative path, a path that climbs, the root, and a path with a new line
        const asked: string[] = [];
        const ran = async (verb: string, at: string): Promise<never> => {
            asked.push(`${verb} ${at}`);
            return await Promise.reject(new Error('git ran in the clone'));
        };
        const clone: Clone = {
            blob: async (_context, at) => await ran('blob', at),
            entries: async (_context, at) => await ran('entries', at),
            head: async (_context, at) => await ran('head', at),
            origin: async (_context, at) => await ran('origin', at),
        };
        const records: readonly Kept[] = ['fleet', '/work/../fleet', '/', '/work/fleet\n'].map(
            (path) => ({ address: tools, clone: path, commit: laid, folder: '', name: 'acme' }),
        );

        // When - each is read by the list of the sources, their update and the list of the Library
        const exits = [];
        for (const held of records) {
            const program = new Program({
                calls: compose({
                    clone,
                    copies: { at: '/copies', open: standing },
                    git: laying().git,
                    open: standing,
                    project: bare,
                    root: '/yours',
                    shipped: new Mapped(),
                    sources: new Tampered([held]),
                }).calls,
                name: 'spwn',
            });
            for (const args of [
                ['sources', 'list'],
                ['sources', 'update'],
                ['library', 'list'],
            ]) {
                const [exit] = await program.told(background(), args);
                exits.push(exit);
            }
        }

        // Then - every call refused it, and git never ran in any clone
        expect([exits, asked]).toStrictEqual([Array.from({ length: 12 }, () => 1), []]);
    });

    // invariant: the list and the show of the Library check the record again themselves, whatever an update did: a
    // source whose copy stands at the commit its record holds, whole and clean, is still refused when the record holds
    // an address `sources add` would refuse, and none of its files is read.
    test('a tampered record is refused by the list and the show, even over a copy that stands', async () => {
        // Given - a copy laid at the commit its record holds, and a record of it whose address git would run as a program
        const read: string[] = [];
        const copy = linted(read);
        const { git, runs } = laying();
        const program = new Program({
            calls: compose({
                clone: unreached,
                copies: {
                    at: '/copies',
                    open: async (path) =>
                        path === '/copies/acme'
                            ? await Promise.resolve(copy)
                            : await Promise.reject(errNoFolder),
                },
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

        // Then - both are refused, git never ran, and no file of the copy was read
        expect([exits, runs(), read]).toStrictEqual([[1, 1], 0, []]);
    });
});
