import { context } from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import {
    answering,
    blob,
    head,
    judging,
    objects,
    plugins,
    stored,
    treeBytes,
} from '../../../__tests__/typed/clone/objects.ts';
import { found } from '../../../__tests__/typed/repository.ts';
import { clone, errForeign } from '../../../composition.ts';

const encoder = new TextEncoder();

describe('folder', () => {
    // invariant: a source's folder is reached from the commit through the trees that name it alone, and only the trees
    // below it are read: a sibling folder, however large, and what it holds, a link among them, are never asked.
    test('a clone is read below its source’s folder alone, every object in one run of git', async () => {
        // Given - a commit whose root holds `plugins` and a sibling `other` holding a link, a tree and a submodule
        const [deep, deepBytes] = stored('tree', treeBytes([['100644', 'x.yaml', blob]]));
        const [other, otherBytes] = stored(
            'tree',
            treeBytes([
                ['120000', 'link', blob],
                ['40000', 'deep', deep],
                ['160000', 'module', head],
            ]),
        );
        const [wide, wideBytes] = stored(
            'tree',
            treeBytes([
                ['40000', 'other', other],
                ['40000', 'plugins', plugins],
                ['100644', 'plugins.yaml', blob],
            ]),
        );
        const [top, topBytes] = stored('commit', encoder.encode(`tree ${wide}\n\nwide\n`));
        const held = new Map([
            ...objects,
            [deep, deepBytes],
            [other, otherBytes],
            [wide, wideBytes],
            [top, topBytes],
        ]);

        // When - the commit is read below `plugins`, below a folder it does not hold, and below a file
        const read = [];
        for (const below of ['plugins', 'missing', 'plugins.yaml', 'plugins/git.yaml/x']) {
            const asked: string[] = [];
            const runner = answering(held, { asked });
            const entries = await clone(runner, found, '/home', judging()).entries(
                context,
                '/work/fleet',
                top,
                below,
            );
            read.push([entries.map((one) => one.path), asked, runner.asked().length]);
        }

        // Then - the folder's file alone, nothing for a folder it lacks, the file itself for a file, each in one run
        expect(read).toStrictEqual([
            [['plugins/git.yaml'], [top, wide, plugins], 1],
            [[], [top, wide], 1],
            [['plugins.yaml'], [top, wide], 1],
            [['plugins/git.yaml'], [top, wide, plugins], 1],
        ]);
    });

    test('a source’s folder that is no clean path below the root is refused before git runs', async () => {
        // Given - folders that climb, that hold an empty step, that start at the root or that end on a slash
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - the commit is read below each
        const told = [];
        for (const below of ['..', 'a/../b', '.', 'a//b', '/plugins', 'plugins/']) {
            told.push(
                await thrown(async () => await typed.entries(context, '/work/fleet', head, below)),
            );
        }

        // Then - each is refused, and git never ran
        expect(told.map((error) => error instanceof Error)).toStrictEqual(told.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });

    // invariant: the origin is read from the clone's own configuration file alone, never one of its work tree: a clone
    // whose configuration turns on `extensions.worktreeConfig`, so that git would read `config.worktree` beside it, is
    // refused as another's.
    test('a clone whose configuration reads a file of its work tree is refused as another’s', async () => {
        // Given - clones whose configuration turns the work tree's file on, in each way git reads a true
        const on = ['true', 'yes', 'on', '1', 'TRUE', ''];
        const off = ['false', 'no', 'off', '0'];

        // When - the origin of each is read
        const told = [];
        for (const value of [...on, ...off]) {
            const config = `remote.origin.url git@github.com:a/b.git\nextensions.worktreeconfig${value === '' ? '' : ` ${value}`}\n`;
            const typed = clone(answering(objects, { config }), found, '/home', judging());
            told.push(await thrown(async () => await typed.origin(context, '/work/fleet')));
        }

        // Then - each turned on is refused as another's, and each turned off reads the origin
        expect(told).toStrictEqual([...on.map(() => errForeign), ...off.map(() => undefined)]);
    });
});
