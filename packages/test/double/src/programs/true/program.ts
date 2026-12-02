import { defineModel } from '../../define.ts';
import { said } from '../../program.ts';

export const program = defineModel({
    scenarios: [{ respond: (state) => [said({}), state], shape: '' }],
    description:
        '`true` with no word, the run that says a machine answers: it prints nothing and exits 0. It reads nothing of a machine.',
    program: 'true',
});
