import { said } from '../../program.ts';
import type { Model } from '../../program.ts';

// value: `true` with no word, the run that says a machine answers: it prints nothing and exits 0. It reads nothing of
// a machine.

export function model(): Model {
    return { claims: [{ answer: (state) => [said({}), state], shape: '' }], program: 'true' };
}
