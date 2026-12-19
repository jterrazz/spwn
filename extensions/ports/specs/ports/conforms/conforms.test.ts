import { conformances, newMachine } from '@spwn/core/engine/extensiontest';

import { ports } from '../../../extension.ts';

describe('conforms', () => {
    test.each(conformances(ports()))(
        'testTheExtensionConformsToTheAPI: %s',
        async (_concept, refusals) => {
            // Given - the extension, as the program lists it

            // When - the concept is judged
            const refused = await refusals();

            // Then - the concept holds it, with nothing to refuse
            expect(refused).toStrictEqual([]);
        },
    );

    test('no call of the ports declares ports.released, a refusal of the old program', () => {
        // Given - the extension, and a machine of the harness to bind its calls to
        const e = ports();
        const machine = newMachine('box', e);

        // When - every failure each call declares, and each command refuses, is read
        const declared = (e.calls ?? []).flatMap((call) => {
            const { errors } = call(machine).meta();
            return [...errors.map((mode) => mode.code), ...(call.command?.refuses ?? [])];
        });

        // Then - none is a refusal of the old program, which the program no longer knows
        expect(declared).toContain('ports.still-shared');
        expect(declared.filter((code) => code.endsWith('.released'))).toStrictEqual([]);
    });
});
