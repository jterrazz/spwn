import { clean, said, unproven } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

const remove: Respond = (state, words) => {
    const file = `${state.home}/${clean(words.path ?? '')}`;
    if (!(file in state.files)) {
        return [unproven, state];
    }
    const next = state.clone();
    delete next.files[file];
    return [said({}), next];
};

// value: `rm -f`, as far as a case has said what it answers: a file named by its path from the working directory,
// which is the home, is removed, and nothing is printed. A file that is not there is answered by an exit no case has
// said yet, so it is unproven. It reads nothing of a machine.
export function model(): Model {
    return { claims: [{ answer: remove, shape: '-f <path>' }], program: 'rm' };
}
