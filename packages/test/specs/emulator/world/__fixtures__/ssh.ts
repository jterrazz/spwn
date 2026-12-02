import { said } from '../../../../double/src/program.ts';
import type { Model } from '../../../../double/src/program.ts';

// value: a stand-in under the name of a real program the kit does not model, which a world must refuse.

export const models: readonly Model[] = [
    { claims: [{ respond: (state) => [said({ stdout: 'ok\n' }), state], shape: '<host> <command>' }], program: 'ssh' },
];
