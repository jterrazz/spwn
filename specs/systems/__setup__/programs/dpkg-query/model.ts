import { compare, said } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

const version: Respond = (state, words) => {
    const named = words.name ?? '';
    const held = state.packages[named];
    if (held === undefined) {
        return [
            said({ exit: 1, stderr: `dpkg-query: no packages found matching ${named}\n` }),
            state,
        ];
    }
    return [said({ stdout: `${held}\n` }), state];
};

// value: `dpkg-query --show`, as far as a case has said what it answers: the version of a package the state holds, on
// a line of its own, or, for one it does not hold, that none was found, and an exit of 1. What it reads of a machine is
// every package and its version.
export function model(): Model {
    return {
        claims: [{ answer: version, shape: '--show --showformat=${Version}\\n <name>' }],
        observe: (state) =>
            Object.keys(state.packages)
                .toSorted(compare)
                .map((named) => `${named}=${state.packages[named] ?? ''}`),
        program: 'dpkg-query',
    };
}
