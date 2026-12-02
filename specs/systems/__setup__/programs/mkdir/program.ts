import { posix } from 'node:path';

import { defineProgram } from '../../define.ts';
import { clean, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const made: Respond = (state, words) => {
    const next = state.clone();
    for (
        let folder = clean(`${state.home}/${words.path ?? ''}`);
        folder !== state.home && folder !== '/';
        folder = posix.dirname(folder)
    ) {
        next.folders[folder] = true;
    }
    return [said({}), next];
};

// value: `mkdir -p`, as far as a case has said what it answers: a folder named by its path from the working directory,
// which is the home, is made with every folder above it, whether or not it was there, and nothing is printed. It reads
// nothing of a machine.

export const program = defineProgram({
    claims: [{ respond: made, shape: '-p <path>' }],
    program: 'mkdir',
});
