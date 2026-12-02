import { said } from '../../../../double/src/program.ts';
import type { Double } from '../../../../double/src/program.ts';

// value: a stand-in under the name of a real program the system does not double, which a bin must refuse.

export const doubles: readonly Double[] = [
    { scenarios: [{ respond: (state) => [said({ stdout: 'ok\n' }), state], shape: '<host> <command>' }], program: 'ssh' },
];
