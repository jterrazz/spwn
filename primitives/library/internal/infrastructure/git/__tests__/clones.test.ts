import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errForeign, errNotExist } from '../../../../contract/ports.ts';
import type { Clone, Entry } from '../../../../contract/ports.ts';
import { errMoved } from '../../../application/gateway/gateways.ts';
import { Clones } from '../clones.ts';

const context = background();

const [one, two] = ['a'.repeat(40), 'b'.repeat(40)];
const encoder = new TextEncoder();

// value: an entry of a file of a commit, whose object is its text.
function file(path: string, text: string, mode = '100644'): Entry {
    return { mode, object: text, path, type: 'blob' };
}

// value: git in a clone whose HEAD is `head`, each commit its entries, each object read as its own name, and which
// says each run it is asked.
function cloneOf(
    head: string,
    commits: Readonly<Record<string, readonly Entry[]>>,
): Clone & { readonly asked: string[] } {
    const asked: string[] = [];
    return {
        asked,
        blob: async (_context, _clone, object) => {
            asked.push(`blob ${object}`);
            return await Promise.resolve(encoder.encode(object));
        },
        entries: async (_context, _clone, commit, folder) => {
            asked.push(`entries ${commit} ${folder}`.trimEnd());
            const entries = commits[commit];
            if (entries === undefined) {
                throw new Error(`fatal: not a tree object: ${commit}`);
            }
            const below = `${folder}/`;
            return await Promise.resolve(
                folder === ''
                    ? entries
                    : entries.filter(
                          (entry) => entry.path === folder || entry.path.startsWith(below),
                      ),
            );
        },
        head: async () => {
            asked.push('head');
            return await Promise.resolve(head);
        },
        origin: async () => await Promise.resolve('git@github.com:acme/fleet.git'),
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

describe('clones', () => {
    test('a clone is read at the commit its record holds, through its objects, whatever its work tree holds', async () => {
        // Given - a clone at one commit holding a file and a folder below it
        const clone = cloneOf(one, {
            [one]: [file('plugins/git.yaml', 'kind: plugin\n'), file('packs/web/README', 'web')],
        });
        const tree = await new Clones(clone).tree(context, '/work/fleet', '', one);

        // When - its root and a folder are listed, a file is read and a path that holds nothing is asked
        const [root, plugins, read, held, none] = [
            await tree.list(context, '.'),
            await tree.list(context, 'plugins'),
            new TextDecoder().decode(await tree.read(context, 'plugins/git.yaml')),
            await tree.stat(context, 'packs/web'),
            await failure(tree.read(context, 'plugins/zed.yaml')),
        ];

        // Then - the tree is the commit's, read through its object
        expect({ held, none, plugins, read, root }).toStrictEqual({
            held: 'folder',
            none: errNotExist,
            plugins: [{ folder: false, name: 'git.yaml' }],
            read: 'kind: plugin\n',
            root: [
                { folder: true, name: 'packs' },
                { folder: true, name: 'plugins' },
            ],
        });
        expect(clone.asked).toStrictEqual(['head', `entries ${one}`, 'blob kind: plugin\n']);
    });

    // invariant: a clone is read below its source's folder alone: the folder, cleaned, is handed to git's program, so no
    // tree beside it is read, and a link beside it fails nothing; a folder that climbs is refused before git runs.
    test('a clone is read below its source’s folder alone, a link beside it never read', async () => {
        // Given - a commit holding a file below `plugins`, and a link beside it
        const clone = cloneOf(one, {
            [one]: [
                file('plugins/git.yaml', 'kind: plugin\n'),
                file('other/out.yaml', '/etc/passwd', '120000'),
            ],
        });
        const clones = new Clones(clone);

        // When - it is read below `plugins/`, and below a folder that climbs
        const tree = await clones.tree(context, '/work/fleet', 'plugins/', one);
        const listed = await tree.list(context, '.');
        const climbing = await failure(clones.tree(context, '/work/fleet', '../plugins', one));

        // Then - the folder's file alone, its folder handed down, and the climbing folder refused before git ran again
        expect([listed, climbing instanceof Error, clone.asked]).toStrictEqual([
            [{ folder: false, name: 'git.yaml' }],
            true,
            ['head', `entries ${one} plugins`],
        ]);
    });

    test('a clone whose HEAD moved from the commit its record holds is refused before any of its files is read', async () => {
        // Given - a clone whose HEAD is another commit than the record's
        const clone = cloneOf(two, { [one]: [file('plugins/git.yaml', 'kind: plugin\n')] });

        // When - it is read at the record's commit
        const told = await failure(new Clones(clone).tree(context, '/work/fleet', '', one));

        // Then - it is errMoved, and nothing of its tree was asked
        expect([told, clone.asked]).toStrictEqual([errMoved, ['head']]);
    });

    test.each([
        ['a link', '120000'],
        ['a submodule', '160000'],
    ])('a commit that holds %s fails the whole read', async (_name, mode) => {
        // Given - a commit holding a file and one entry of that mode
        const clone = cloneOf(one, {
            [one]: [
                file('plugins/git.yaml', 'kind: plugin\n'),
                {
                    ...file('plugins/out.yaml', '/etc/passwd', mode),
                    type: mode === '160000' ? 'commit' : 'blob',
                },
            ],
        });

        // When - the clone is read
        const told = await failure(new Clones(clone).tree(context, '/work/fleet', '', one));

        // Then - the whole read fails, and no object was read
        expect(told).toBeInstanceOf(Error);
        expect(clone.asked.filter((asked) => asked.startsWith('blob'))).toStrictEqual([]);
    });

    test('what changed between two commits is every path added, removed or holding another object, sorted', async () => {
        // Given - two commits of a clone
        const clone = cloneOf(two, {
            [one]: [file('a.yaml', 'a'), file('b.yaml', 'b'), file('c.yaml', 'c')],
            [two]: [file('a.yaml', 'a'), file('b.yaml', 'B'), file('d.yaml', 'd')],
        });

        // When - what changed between them is asked, and between one and itself
        const clones = new Clones(clone);
        const changed = await clones.changed(context, '/work/fleet', one, two);
        const none = await clones.changed(context, '/work/fleet', one, one);

        // Then - the three paths that differ, and none
        expect([changed, none]).toStrictEqual([['b.yaml', 'c.yaml', 'd.yaml'], []]);
    });

    // invariant: a commit the clone no longer holds, gone after a rebase and a prune, leaves nothing to compare with:
    // every file of the new commit is said changed, and the update goes on.
    test('what changed from a commit the clone no longer holds is every file of the new commit', async () => {
        // Given - a clone that holds the new commit alone
        const clone = cloneOf(two, { [two]: [file('b.yaml', 'b'), file('a.yaml', 'a')] });

        // When - what changed from the old commit is asked
        const changed = await new Clones(clone).changed(context, '/work/fleet', one, two);

        // Then - every file of the new commit, sorted
        expect(changed).toStrictEqual(['a.yaml', 'b.yaml']);
    });

    test('a clone refused as another user’s when its old commit is listed stays refused', async () => {
        // Given - a clone whose new commit lists, and whose old commit is refused as another user's
        const clone = cloneOf(two, { [two]: [file('a.yaml', 'a')] });
        const refusing = {
            ...clone,
            entries: async (asked: Context, at: string, commit: string, folder: string) =>
                commit === one
                    ? await Promise.reject(errForeign)
                    : await clone.entries(asked, at, commit, folder),
        };

        // When - what changed from the old commit is asked
        const told = await failure(new Clones(refusing).changed(context, '/work/fleet', one, two));

        // Then - errForeign, never a list of changes
        expect(told).toBe(errForeign);
    });

    // invariant: a file of a clone is read at most at the bytes a file of the Library is read at, as a file of a copy
    // is: one past them is refused, its bytes never answered.
    test('a file of a clone past 1 MiB is refused, and one of 1 MiB is read', async () => {
        // Given - a commit holding a file of 1 MiB and one a byte past it
        const most = 1_048_576;
        const clone = cloneOf(one, {
            [one]: [file('plugins/full.yaml', 'full'), file('plugins/past.yaml', 'past')],
        });
        const sized = {
            ...clone,
            blob: async (asked: Context, at: string, object: string) => {
                await clone.blob(asked, at, object);
                return new Uint8Array(object === 'full' ? most : most + 1);
            },
        };
        const tree = await new Clones(sized).tree(context, '/work/fleet', '', one);

        // When - each is read
        const [full, past] = [
            await tree.read(context, 'plugins/full.yaml'),
            await failure(tree.read(context, 'plugins/past.yaml')),
        ];

        // Then - the first is read whole, the second refused
        expect([full.length, past instanceof Error]).toStrictEqual([most, true]);
    });
});
