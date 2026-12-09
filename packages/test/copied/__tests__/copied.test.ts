import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { copiedFrom, heldIn } from '../copied.ts';

// value: a folder copied from a commit of git, four files of five, its README left out, beside the commit's object
// and the listing `git ls-tree -r` wrote of its tree; `b.txt` sorts between the folders `a` and `c`, and `a.txt`
// before the folder `a`, as git sorts a tree.
const copy = join(import.meta.dir, '__fixtures__/copy');
const object = readFileSync(join(import.meta.dir, '__fixtures__/copy.commit'));
const tree = readFileSync(join(import.meta.dir, '__fixtures__/copy.tree'), 'utf8');

// value: the commit the folder was copied from, and the tree it names, as git named them.
const commit = '69375f6b4e51ccfa365281e65e0ae6befde8b6a9';
const named = '6d4556289127295c9a4f56cfd93b55343a03ba73';

// value: the blob of `ONE\n`, and the tree git names for the commit's files once `a/b.txt` holds it.
const changedBlob = 'a2628c1e0953c4bbb3f2195093dab29f1f7ee77e';
const changedTree = 'a73b297ea550e57401be8a231fe52447aa73a115';

function changed(path: string, bytes: Buffer): ReadonlyMap<string, Buffer> {
    return new Map([...heldIn(copy), [path, bytes]]);
}

describe('copied', () => {
    test('a folder copied whole from a commit is that commit, the files it leaves out named', () => {
        // Given - a folder copied from a commit, and the record of that commit
        const held = heldIn(copy);

        // When - the folder is held to the record of its commit
        const copied = copiedFrom(held, object, tree);

        // Then - it names the commit, differs in nothing, and leaves the README out
        expect(copied).toStrictEqual({ commit, differences: [], left: ['README.md'] });
    });

    test('every file below the folder is held, by its path, whatever its depth', () => {
        // Given - a folder whose files lie one, two and three folders deep
        const folder = copy;

        // When - the folder is read
        const held = heldIn(folder);

        // Then - its four files, the deepest among them
        expect([...held.keys()].toSorted()).toStrictEqual([
            'a.txt',
            'a/b.txt',
            'b.txt',
            'c/d/e.yaml',
        ]);
    });

    test('a file changed in the folder differs from its file at the commit', () => {
        // Given - a file of the folder that holds other bytes
        const held = changed('a/b.txt', Buffer.from('ONE\n'));

        // When - the folder is held to the record of its commit
        const copied = copiedFrom(held, object, tree);

        // Then - that file is told
        expect(copied.differences).toStrictEqual([`a/b.txt differs from its file at ${commit}`]);
    });

    test('a file the commit does not hold is told, at the root or deep below it', () => {
        // Given - a folder that holds a file the commit has not, and one that holds such a file two folders deep
        const added = changed('z.txt', Buffer.from('z\n'));
        const deep = changed('c/d/f.yaml', Buffer.from('kind: three\n'));

        // When - each is held to the record of the commit
        const extra = copiedFrom(added, object, tree);
        const below = copiedFrom(deep, object, tree);

        // Then - each is told
        expect([extra.differences, below.differences]).toStrictEqual([
            [`z.txt is no file of ${commit}`],
            [`c/d/f.yaml is no file of ${commit}`],
        ]);
    });

    test('a record of the tree changed with the file it names is not the tree the commit names', () => {
        // Given - the file changed, and the record changed to name its new blob
        const forged = tree.replace('f719efd430d52bcfc8566a43b2eb655688d38871', changedBlob);

        // When - the folder is held to that record
        const copied = copiedFrom(changed('a/b.txt', Buffer.from('ONE\n')), object, forged);

        // Then - the file matches the record, but the record makes another tree than the commit's
        expect(copied.differences).toStrictEqual([
            `commit ${commit} names the tree ${named}, its record makes ${changedTree}`,
        ]);
    });

    test('a commit object changed to name the forged tree is another commit', () => {
        // Given - the record forged as above, and the commit's object made to name its tree
        const forged = tree.replace('f719efd430d52bcfc8566a43b2eb655688d38871', changedBlob);
        const renamed = Buffer.from(object.toString('utf8').replace(named, changedTree));

        // When - the folder is held to both
        const copied = copiedFrom(changed('a/b.txt', Buffer.from('ONE\n')), renamed, forged);

        // Then - nothing differs, but the commit is not the one the folder was copied from
        expect([copied.differences, copied.commit === commit]).toStrictEqual([[], false]);
    });

    test('a record that is no listing of git ls-tree -r is refused', () => {
        // Given - a record of the tree whose line names no blob
        const forged = '100644 blob nothing\ta.txt\n';

        // Then - it is refused
        expect(() => copiedFrom(heldIn(copy), object, forged)).toThrow(
            'the record of the tree holds a line git ls-tree -r writes not: 100644 blob nothing\ta.txt',
        );
    });
});
