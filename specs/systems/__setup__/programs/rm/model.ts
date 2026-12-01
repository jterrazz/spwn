import { clean, said, unproven, without } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

const remove: Respond = (state, words) => {
    const file = `${state.home}/${clean(words.path ?? '')}`;
    if (!(file in state.files)) {
        return [unproven, state];
    }
    const next = state.clone();
    next.files = without(next.files, file);
    return [said({}), next];
};

// value: `rm -f`, a file named from the home removed in silence; a file that is not there is unproven.

export function model(): Model {
    return { claims: [{ answer: remove, shape: '-f <path>' }], program: 'rm' };
}
