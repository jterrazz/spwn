import { said } from '../../__setup__/program.ts';
import type { Model } from '../../__setup__/program.ts';

// value: a stand-in under the name of a real program the kit does not model, which a world must refuse.

export const models: readonly Model[] = [
    { claims: [{ answer: (state) => [said({ stdout: 'ok\n' }), state], shape: '<host> <command>' }], program: 'ssh' },
];
