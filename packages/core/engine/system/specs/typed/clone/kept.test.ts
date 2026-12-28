import { context } from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import {
    answering,
    blob,
    blobBytes,
    file,
    head,
    judging,
    objects,
} from '../../../__tests__/typed/clone/objects.ts';
import { found } from '../../../__tests__/typed/repository.ts';
import { clone, errForeign } from '../../../composition.ts';
import type { Standing } from '../../../composition.ts';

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

    test('a tree kept is refused once its clone is written by others, and git is not run', async () => {
        // Given - a clone whose tree was read, then whose HEAD others may write
        const told: Record<string, Standing> = {};
        const git = answering();
        const typed = clone(git, found, '/home', judging(told));
        await typed.entries(context, at, head, 'plugins');
        told[`${at}/.git/HEAD`] = { ...file, mode: 0o666 };

        // When - it is read again
        const refused = await thrown(async () => await typed.entries(context, at, head, 'plugins'));

        // Then - it is refused as a clone that is not its user's alone
        expect(refused).toBe(errForeign);
        expect(git.asked()).toHaveLength(1);
    });
});
