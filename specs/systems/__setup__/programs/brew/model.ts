import { compare, said } from '../../program.ts';
import type { Model } from '../../program.ts';

// value: `brew list --cask`, the read of the store's `cask` methods, as far as a case has said what it answers: the
// casks the state holds, one a line in order, and nothing for none. An install is unproven: no case runs one. What it
// reads of a machine is those casks.

export function model(): Model {
    return {
        claims: [
            {
                answer: (state) => {
                    const casks = state.casks.toSorted(compare);
                    return [
                        said({ stdout: casks.length === 0 ? '' : `${casks.join('\n')}\n` }),
                        state,
                    ];
                },
                shape: 'list --cask',
            },
        ],
        observe: (state) => state.casks.toSorted(compare),
        program: 'brew',
    };
}
