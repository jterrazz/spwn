import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { copiedFrom, heldIn } from '../copied.ts';

// value: a folder copied from a commit of git, three files of four, its README left out, beside the commit's object
// and the listing `git ls-tree -r` wrote of its tree.
const fixtures = join(import.meta.dir, '__fixtures__');
const copy = join(fixtures, 'copy');
const object = readFileSync(join(fixtures, 'copy.commit'));
const tree = readFileSync(join(fixtures, 'copy.tree'), 'utf8');

// value: the commit the folder was copied from, and the tree it names, as git named them.
const commit = 'e608c090af5fc1a0393fc969657113fe9f080a20';
const named = '9b683e49b3ac39b8aecfa5187ff3b64fc7c13a77';

// value: the blob of `ONE\n`, and the tree git names for the commit's files once `a/b.txt` holds it.
const changedBlob = 'a2628c1e0953c4bbb3f2195093dab29f1f7ee77e';
const changedTree = 'fcb8f7d2718fb5368254d9d1117f406b78fb5f24';

function changed(path: string, bytes: Buffer | undefined): ReadonlyMap<string, Buffer | undefined> {
    return new Map([...heldIn(copy), [path, bytes]]);
}

describe('copied', () => {
    test('a folder copied whole from a commit is that commit, the files it leaves out named', () => {
        // When - the folder is held to the record of its commit
        const copied = copiedFrom(heldIn(copy), object, tree);

        // Then - it names the commit, differs in nothing, and leaves the README out
        expect(copied).toStrictEqual({ commit, differences: [], left: ['README.md'] });
    });

    test('every file below the folder is held, by its path, whatever its depth', () => {
        // When - the folder is read
        const held = heldIn(copy);

        // Then - its three files, the deepest among them
        expect([...held.keys()].toSorted()).toStrictEqual(['a.txt', 'a/b.txt', 'c/d/e.yaml']);
    });

    test('a file changed in the folder differs from its file at the commit', () => {
        // When - a file of the folder holds other bytes
        const copied = copiedFrom(changed('a/b.txt', Buffer.from('ONE\n')), object, tree);

        // Then - that file is told
        expect(copied.differences).toStrictEqual([`a/b.txt differs from its file at ${commit}`]);
    });

    test('a file the commit does not hold, or a path that is no file, is told', () => {
        // When - the folder holds a file the commit has not, and a path that is no file
        const extra = copiedFrom(changed('z.txt', Buffer.from('z\n')), object, tree);
        const noFile = copiedFrom(changed('a.txt', undefined), object, tree);

        // Then - each is told
        expect([extra.differences, noFile.differences]).toStrictEqual([
            [`z.txt is no file of ${commit}`],
            [`a.txt is no file of ${commit}`],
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
        // Then - a line with no blob name is refused
        expect(() => copiedFrom(heldIn(copy), object, '100644 blob nothing\ta.txt\n')).toThrow(
            'the record of the tree holds a line git ls-tree -r writes not: 100644 blob nothing\ta.txt',
        );
    });
});
