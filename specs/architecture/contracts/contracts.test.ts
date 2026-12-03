import { fileURLToPath } from 'node:url';

import {
    declaredRules,
    judgedProgram,
    notAPlace,
    readsThough,
} from '../__setup__/declared/catalogue.ts';
import { declaredIn } from '../__setup__/declared/declared.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: the time every contract of the tree is loaded and judged, in milliseconds: about five hundred times its
// measure, 35 ms on development-linux at load 1 (2026-12-03), since the first import of a contract loads its zone.
const loadingTheContracts = 20_000;

describe('contracts', () => {
    test(
        'no rule of the declarations refuses the calls the contracts of the tree declare',
        async () => {
            // Given - every call the contracts declare, and the reasons the rules let stand
            const calls = await declaredIn(root);

            // Then - the contracts were read, and no rule says anything of them
            expect(
                calls.some((one) => one.name === 'machines.delete' && one.mark === 'confirm'),
            ).toBe(true);
            expect(judgedProgram(declaredRules, { calls, notAPlace, readsThough })).toStrictEqual(
                {},
            );
        },
        loadingTheContracts,
    );
});
