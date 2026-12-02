import { defineModel } from '../../define.ts';
import { compare, said } from '../../program.ts';

export const program = defineModel({
    scenarios: [
        {
            respond: (state) => {
                const casks = state.casks.toSorted(compare);
                return [said({ stdout: casks.length === 0 ? '' : `${casks.join('\n')}\n` }), state];
            },
            shape: 'list --cask',
        },
    ],
    description:
        "`brew list --cask`, the read of the store's `cask` methods, as far as a case has said what it answers: the casks the state holds, one a line in order, and nothing for none. An install is refused: no case runs one. What it reads of a machine is those casks.",
    observe: (state) => state.casks.toSorted(compare),
    program: 'brew',
});
