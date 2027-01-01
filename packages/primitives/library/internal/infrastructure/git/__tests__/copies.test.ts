import { besideOn } from '@spwn/core/kernel/call/beside';
import { background } from '@spwn/core/kernel/confirmation/context';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { errNoFolder } from '../../../../contract/ports.ts';
import type { Filesystem, Folder, Git } from '../../../../contract/ports.ts';
import type { Address } from '../../../domain/address.ts';
import { addressed } from '../../../domain/address.ts';
import { Copies } from '../copies.ts';

const context = background();

const fetched = 'a'.repeat(40);
const before = 'b'.repeat(40);

// value: git that says what it is asked, lays a folder where it clones, and answers `head` and `status` with what it is
// handed.
class Asked implements Git {
    readonly runs: string[] = [];
    readonly #head: string;
    readonly #fetch: string;
    readonly #status: readonly string[];

    constructor(head = fetched, fetch = fetched, status: readonly string[] = []) {
        this.#fetch = fetch;
        this.#head = head;
        this.#status = status;
    }

    readonly status = async (_context: unknown, copy: string): Promise<readonly string[]> => {
        this.runs.push(`status ${copy}`);
        return await Promise.resolve(this.#status);
    };

    readonly clone = async (_context: unknown, _address: string, into: string): Promise<void> => {
        this.runs.push(`clone ${into}`);
        mkdirSync(into, { recursive: true });
        await Promise.resolve();
    };

    readonly fetch = async (_context: unknown, _address: string, copy: string): Promise<string> => {
        this.runs.push(`fetch ${copy}`);
        return await Promise.resolve(this.#fetch);
    };

    readonly checkout = async (_context: unknown, copy: string): Promise<void> => {
        this.runs.push(`checkout ${copy}`);
        await Promise.resolve();
    };

    readonly head = async (_context: unknown, copy: string): Promise<string> => {
        this.runs.push(`head ${copy}`);
        return await Promise.resolve(this.#head);
    };

    readonly changed = async (_context: unknown, copy: string): Promise<readonly string[]> => {
        this.runs.push(`changed ${copy}`);
        return await Promise.resolve([]);
    };
}

// value: a folder of a copy that says each file it is asked to read, and holds none.
function counting(asked: string[]): Folder {
    return {
        create: async () => {
            await Promise.resolve();
        },
        createEntry: async () => {
            await Promise.resolve();
        },
        list: async () => await Promise.resolve([]),
        read: async (_context, name) => {
            asked.push(name);
            return await Promise.resolve(new Uint8Array());
        },
        replace: async () => {
            await Promise.resolve();
        },
    };
}

// value: the error a promise ends with, or undefined when it ends with none.
async function failure(running: Promise<unknown>): Promise<unknown> {
    try {
        await running;
        return undefined;
    } catch (error) {
        return error;
    }
}

const address: Address = addressed('https://github.com/acme/tools.git');

// value: the copies of a folder whose copy stands, over git, read by nothing.
function copiesOf(git: Git): Copies {
    return new Copies({
        copies: { at: '/copies', open: async () => await Promise.resolve(counting([])) },
        git,
        read: (): Filesystem => {
            throw new Error('no copy is read');
        },
    });
}

describe('Copies', () => {
    // invariant: a name that would lay a copy anywhere but in its own folder right under the folder of the copies is
    // refused by the adapter itself, whatever handed it: git never runs, the door never opens, and nothing is made.
    test('testACopyNeverLeavesTheFolderOfTheCopies', async () => {
        // Given - the folder of the copies, under a folder that holds nothing else
        const above = mkdtempSync(join(tmpdir(), 'library-copies-'));
        const at = join(above, 'sources');
        const opened: string[] = [];
        const taken: string[] = [];
        const runs: string[] = [];
        try {
            // When - a copy is fetched, compared and read under each name that would leave it
            for (const name of ['../x', '..', '.', '', 'a/b', 'x/.', '../sources/x']) {
                const git = new Asked();
                const copies = new Copies({
                    copies: {
                        at,
                        open: async (path) => {
                            opened.push(path);
                            return await Promise.reject(errNoFolder);
                        },
                    },
                    git,
                    read: (): Filesystem => {
                        throw new Error('no copy is read');
                    },
                });
                const asked = [
                    ['fetch', copies.fetch(context, name, address)],
                    ['changed', copies.changed(context, name, 'c0', 'c1')],
                    ['tree', copies.tree(context, name, '', fetched)],
                ] as const;
                for (const [what, running] of asked) {
                    if ((await failure(running)) === undefined) {
                        taken.push(`${what} ${JSON.stringify(name)}`);
                    }
                }
                runs.push(...git.runs);
            }

            // Then - none was taken, git never ran, the door never opened, and nothing was made
            expect([taken, runs, opened, readdirSync(above)]).toStrictEqual([[], [], [], []]);
        } finally {
            rmSync(above, { force: true, recursive: true });
        }
    });

    // invariant: a copy is read only while it stands at the commit its record holds, by its whole hash: one that stands
    // at another commit, or a record whose commit is no whole hash, is refused, and none of its files is read.
    test('a copy that does not stand at the commit its record holds is never read', async () => {
        // Given - a copy that stands at one commit
        const read: string[] = [];
        const opened = counting(read);
        const copies = new Copies({
            copies: { at: '/copies', open: async () => await Promise.resolve(opened) },
            git: new Asked(before),
            read: (folder) => ({
                list: async () => await Promise.resolve([]),
                read: async (asked, file) => await folder.read(asked, file, 1),
                stat: async () => await Promise.resolve('file'),
            }),
        });

        // When - it is read at another commit, at a commit that is no whole hash, and at its own
        const elsewhere = await failure(copies.tree(context, 'acme', '', fetched));
        const short = await failure(copies.tree(context, 'acme', '', 'b'.repeat(7)));
        const own = await copies.tree(context, 'acme', '', before);
        await own.read(context, 'plugins/lint.yaml');

        // Then - the two first are refused before any file is read, and the copy is read at its own commit alone
        expect([String(elsewhere), String(short), read]).toStrictEqual([
            'Error: the copy does not stand at the commit its record holds',
            'Error: the copy does not stand at the commit its record holds',
            ['plugins/lint.yaml'],
        ]);
    });

    // invariant: a commit is a whole hash before git is asked where the copy stands: a record that names a short one is
    // refused even when git says the copy stands at it.
    test('a copy whose record names a short hash is never read, whatever git answers', async () => {
        // Given - a copy git says stands at a short hash
        const read: string[] = [];
        const opened = counting(read);
        const copies = new Copies({
            copies: { at: '/copies', open: async () => await Promise.resolve(opened) },
            git: new Asked('abc1234'),
            read: (folder) => ({
                list: async () => await Promise.resolve([]),
                read: async (asked, file) => await folder.read(asked, file, 1),
                stat: async () => await Promise.resolve('file'),
            }),
        });

        // When - it is read at that short hash
        const told = await failure(copies.tree(context, 'acme', '', 'abc1234'));

        // Then - it is refused, and none of its files is read
        expect([String(told), read]).toStrictEqual([
            'Error: the copy does not stand at the commit its record holds',
            [],
        ]);
    });

    // invariant: a copy is read, and a fetch answered, only while git says the copy holds its commit's files alone: a
    // file changed, added or ignored, or a tree a run cut short left mixed, is refused before any file is read, and a
    // fetch that leaves one is refused, nothing answered to follow.
    test('a copy that holds a file its commit does not is never read, nor fetched', async () => {
        // Given - copies at their commit, one with a file changed, one added, one ignored, and one clean
        const touched = [
            [' M plugins/lint.yaml'],
            ['?? plugins/evil.yaml'],
            ['!! plugins/evil.yaml'],
        ];
        const read: string[] = [];
        const reading = (status: readonly string[]): Copies =>
            new Copies({
                copies: {
                    at: '/copies',
                    open: async () => await Promise.resolve(counting(read)),
                },
                git: new Asked(fetched, fetched, status),
                read: (folder) => ({
                    list: async () => await Promise.resolve([]),
                    read: async (asked, file) => await folder.read(asked, file, 1),
                    stat: async () => await Promise.resolve('file'),
                }),
            });

        // When - each is read at its commit and fetched, and the clean one read
        const told: string[] = [];
        for (const status of touched) {
            const copies = reading(status);
            const refused = await Promise.all([
                failure(copies.tree(context, 'acme', '', fetched)),
                failure(copies.fetch(context, 'acme', address)),
            ]);
            told.push(...refused.map(String));
        }
        const clean = await reading([]).tree(context, 'acme', '', fetched);
        await clean.read(context, 'plugins/lint.yaml');

        // Then - each touched copy is refused, read and fetch alike, and the clean one alone is read
        expect([told, read]).toStrictEqual([
            touched.flatMap(() => [
                'Error: the copy holds files the commit its record holds does not',
                'Error: the copy holds files the commit its record holds does not',
            ]),
            ['plugins/lint.yaml'],
        ]);
    });

    // invariant: a fetch answers the commit the copy stands at once laid, by its whole hash, or fails: a checkout that
    // left the copy elsewhere, and a fetch that names no whole hash, are refused, and nothing is answered to follow.
    test('a fetch whose copy does not stand at the commit fetched is refused', async () => {
        // Given - a copy whose checkout leaves it where it stood, and git that names a commit by a short hash
        const stuck = new Asked(before, fetched);
        const short = new Asked('abc1234', 'abc1234');

        // When - each is fetched
        const left = await failure(copiesOf(stuck).fetch(context, 'acme', address));
        const named = await failure(copiesOf(short).fetch(context, 'acme', address));

        // Then - both are refused, and the short hash is never handed to a checkout
        expect([String(left), String(named), short.runs]).toStrictEqual([
            'Error: the copy does not stand at the commit its record holds',
            'Error: the copy does not stand at the commit its record holds',
            ['fetch /copies/acme'],
        ]);
    });

    // invariant: the network is waited for with the act's keys lent, and no file of a copy moves before they are back.
    test('testAFetchLendsTheNetworkAlone', async () => {
        // Given - an act that says when its keys are lent
        const git = new Asked();
        const lending = besideOn(context, async (part) => {
            git.runs.push('lent');
            const ended = await part();
            git.runs.push('back');
            return ended;
        });

        // When - a copy that stands is fetched
        await copiesOf(git).fetch(lending, 'tools', address);

        // Then - the fetch alone ran meanwhile
        expect(git.runs).toStrictEqual([
            'lent',
            'fetch /copies/tools',
            'back',
            'checkout /copies/tools',
            'head /copies/tools',
            'status /copies/tools',
        ]);
    });
});
