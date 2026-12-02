import { posix } from 'node:path';

import { defineModel } from '../../define.ts';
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

export const program = defineModel({
    scenarios: [{ respond: made, shape: '-p <path>' }],
    description:
        '`mkdir -p`, as far as a case has said what it answers: a folder named by its path from the working directory, which is the home, is made with every folder above it, whether or not it was there, and nothing is printed. It reads nothing of a machine.',
    program: 'mkdir',
});
