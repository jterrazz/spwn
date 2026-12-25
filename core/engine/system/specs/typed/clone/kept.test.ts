import { clone, errForeign } from '../../../composition.ts';
import type { Standing } from '../../../composition.ts';
import { context } from '../../__setup__/plan.ts';
import { thrown } from '../../__setup__/runner.adapter.ts';
import { found } from '../__setup__/repository.ts';
import {
    answering,
    blob,
    blobBytes,
    file,
    head,
    judging,
    objects,
    reading,
} from './__setup__/objects.ts';

const at = '/work/fleet';

describe('kept', () => {
    // invariant: a plan of a file reads the same shared files many times over, and on a Mac each run of git is several
    // programs: an object, whose name is the sum of its bytes, is asked of git once and given whole each time.
    test('an object read twice in a clone is asked of git once, and what one reader does to its bytes reaches no other', async () => {
        // Given - a clone read by a git that counts its runs, its bytes its own
        const git = answering(new Map([...objects, [blob, blobBytes.slice()]]));
        const typed = clone(git, found, '/home', judging());

        // When - the blob is read three times, the first two readers writing over what they were given
        const first = await typed.blob(context, at, blob);
        first.fill(0);
        const second = await typed.blob(context, at, blob);
        second.fill(0);
        const third = await typed.blob(context, at, blob);

        // Then - git ran once, and the last reader has the object's own bytes
        expect([git.asked().length, third]).toStrictEqual([1, blobBytes]);
    });

    // invariant: what was kept of a clone opens it to nobody: the clone is judged before each answer.
    test('an object kept is refused once its clone is written by others', async () => {
        // Given - a clone whose blob was read, then whose configuration others may write
        const told: Record<string, Standing> = {};
        const typed = clone(answering(), found, '/home', judging(told));
        await typed.blob(context, at, blob);
        told[`${at}/.git/config`] = { ...file, mode: 0o666 };

        // When - it is read again
        const refused = await thrown(async () => await typed.blob(context, at, blob));

        // Then - it is refused as a clone that is not its user's alone
        expect(refused).toBe(errForeign);
    });

    // invariant: the window reads the Library each half minute, and a clone nobody touched meanwhile starts no program.
    test('the tree of a commit read twice is asked of git once', async () => {
        // Given - a clone read by a git that counts its runs
        const git = answering();
        const typed = clone(git, found, '/home', judging());

        // When - the tree of its commit is read twice
        const first = await typed.entries(context, at, head, 'plugins');
        const second = await typed.entries(context, at, head, 'plugins');

        // Then - git ran once, and both are the same tree
        expect(second).toStrictEqual(first);
        expect(git.asked()).toHaveLength(1);
    });

    test.each([
        ['a branch of its own file', 'refs/heads/main', { 'refs/heads/main': `${head}\n` }, {}],
        ['a branch git packed', 'refs/heads/main', {}, { 'packed-refs': 'one' }],
    ])('a HEAD on %s is asked of git once', async (_name, ref, branches, marks) => {
        // Given - a clone on that branch, read by a git that counts its runs
        const git = answering();
        const judge = reading(`${at}/.git`, { HEAD: `ref: ${ref}\n`, ...branches }, marks);
        const typed = clone(git, found, '/home', judge);

        // When - the commit of its HEAD is read twice
        const read = [await typed.head(context, at), await typed.head(context, at)];

        // Then - git ran once
        expect(read).toStrictEqual([head, head]);
        expect(git.asked()).toHaveLength(1);
    });

    test.each([
        ['its branch moves', { 'refs/heads/main': `${'a'.repeat(40)}\n` }, {}],
        ['it goes to another branch', { HEAD: 'ref: refs/heads/other\n' }, {}],
        [
            'git packs its branches again',
            { 'refs/heads/main': undefined },
            { 'packed-refs': 'two' },
        ],
    ])('a HEAD is asked of git again once %s', async (_name, words, seen) => {
        // Given - a clone on a branch, its HEAD read
        const git = answering();
        const texts: Record<string, string | undefined> = {
            HEAD: 'ref: refs/heads/main\n',
            'refs/heads/main': `${head}\n`,
            'refs/heads/other': `${head}\n`,
        };
        const marks: Record<string, string> = { 'packed-refs': 'one' };
        const typed = clone(git, found, '/home', reading(`${at}/.git`, texts, marks));
        await typed.head(context, at);

        // When - it changes and is read again
        Object.assign(texts, words);
        Object.assign(marks, seen);
        await typed.head(context, at);

        // Then - git was asked again
        expect(git.asked()).toHaveLength(2);
    });

    test.each([
        ['a path that climbs', 'ref: refs/../../secret\n'],
        ['a branch that names another', 'ref: refs/heads/alias\n'],
    ])('a HEAD on %s is asked of git each time', async (_name, words) => {
        // Given - a clone whose HEAD its files do not say plainly
        const git = answering();
        const typed = clone(
            git,
            found,
            '/home',
            reading(`${at}/.git`, { HEAD: words, 'refs/heads/alias': 'ref: refs/heads/main\n' }),
        );

        // When - it is read twice
        await typed.head(context, at);
        await typed.head(context, at);

        // Then - git ran twice
        expect(git.asked()).toHaveLength(2);
    });
});
