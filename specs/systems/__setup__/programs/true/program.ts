import { defineProgram } from '../../define.ts';
import { said } from '../../program.ts';

// value: `true` with no word, the run that says a machine answers: it prints nothing and exits 0. It reads nothing of
// a machine.

export const program = defineProgram({
    claims: [{ respond: (state) => [said({}), state], shape: '' }],
    program: 'true',
});
