import { afterAll } from 'bun:test';
import { tmpdir } from 'node:os';

import { closed, opened, rootOf, sweep } from '../../run/folder.ts';

const root = rootOf(tmpdir());
sweep(root);
const folder = opened(root);
process.env.TMPDIR = folder;

// invariant: a hook of a preload runs once, after the last file of the run.
afterAll(() => {
    const left = closed(folder);
    if (left.length > 0) {
        throw new Error(
            `the tests left ${String(left.length)} in the temporary folder: ${left.slice(0, 20).join(' ')}. Remove each in the file that made it, or make it with lastingFolder of @spwn/test/run`,
        );
    }
});
